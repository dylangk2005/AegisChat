"""Unit tests for 2-phase Video pipeline (Grid Motion Diff 4x4, Zoom-in, Early Stop, /tmp cleanup)."""

from __future__ import annotations

import os
import time
from pathlib import Path

import numpy as np

from schemas import ClassProbabilities, GlobalConfigPayload
from video.ffmpeg_extractor import ExtractedFrame, JobScratchManager
from video.motion_filter import filter_static_frames
from video.temporal_agg import run_two_phase_aggregation
from vision.mock_classifier import MockClassifier


def _frame(ts: float, rgb: np.ndarray) -> ExtractedFrame:
    return ExtractedFrame(timestamp_sec=ts, frame_rgb=rgb, jpeg_bytes=b"")


def test_motion_filter_drops_static_and_keeps_corner_motion() -> None:
    base = np.full((128, 128, 3), 80, dtype=np.uint8)
    frames = [_frame(float(i), base.copy()) for i in range(5)]
    kept, saved = filter_static_frames(frames)
    assert len(kept) == 1
    assert saved == 0.8

    # Mutate ONLY top-left corner cell (1/16th of image): Grid Motion Diff 4x4 must keep it.
    corner_changed = base.copy()
    corner_changed[0:32, 0:32] = 240
    frames_with_corner = [_frame(0.0, base.copy()), _frame(1.0, base.copy()), _frame(2.0, corner_changed)]
    kept2, _ = filter_static_frames(frames_with_corner)
    assert len(kept2) == 2
    assert kept2[1].timestamp_sec == 2.0


def test_temporal_agg_noise_single_frame_cleared_after_zoom_and_short_video() -> None:
    cfg = GlobalConfigPayload()
    safe_img = np.full((64, 64, 3), 40, dtype=np.uint8)
    safe_img[:, :, 1] = 160  # Greenish -> Safe
    noisy_img = np.full((64, 64, 3), 20, dtype=np.uint8)
    noisy_img[:, :, 0] = 230  # Reddish -> triggers zoom at t=2.0

    clf = MockClassifier()

    # Short < 3 frames video runs cleanly (W = min(3, K)).
    short_res = run_two_phase_aggregation([_frame(0.0, safe_img), _frame(1.0, safe_img)], clf, cfg)
    assert short_res.s_video < 0.30
    assert short_res.early_stopped is False

    # Phase 2 zoom around noisy frame returns clean neighbor frames -> single frame doesn't force early stop.
    def mock_zoom(start_sec: float, duration_sec: float) -> list[ExtractedFrame]:
        return [
            _frame(start_sec + 0.3, safe_img),
            _frame(start_sec + 0.6, safe_img),
            _frame(start_sec + 0.9, safe_img),
        ]

    res = run_two_phase_aggregation(
        [_frame(0.0, safe_img), _frame(2.0, noisy_img), _frame(4.0, safe_img)],
        clf,
        cfg,
        zoom_extractor=mock_zoom,
    )
    assert res.zoomed_regions_count == 1
    assert res.early_stopped is False


def test_temporal_agg_phase1_scans_all_segments_and_skips_phase2_zoom_on_extreme() -> None:
    cfg = GlobalConfigPayload()
    extreme_img = np.full((64, 64, 3), 10, dtype=np.uint8)
    extreme_img[:, :, 0] = 230

    class ExtremeSegmentsClassifier(MockClassifier):
        def predict_batch_probs(self, items):
            out = []
            for arr in items:
                if arr[0, 0, 0] > 200:
                    out.append(ClassProbabilities(Safe=0.05, Blood_Gore=0.85, Weapon_Threat=0.05, Fighting_Assault=0.05))
                else:
                    out.append(ClassProbabilities(Safe=0.92, Blood_Gore=0.03, Weapon_Threat=0.03, Fighting_Assault=0.02))
            return out

    safe_img = np.full((64, 64, 3), 40, dtype=np.uint8)
    # 12 frames with violent segments at t=0..1 and t=10..11 -> Phase 1 scans all 12 frames,
    # detects BOTH segments, while early_stopped skips Phase 2 zoom.
    frames = (
        [_frame(0.0, extreme_img), _frame(1.0, extreme_img)]
        + [_frame(float(i), safe_img) for i in range(2, 10)]
        + [_frame(10.0, extreme_img), _frame(11.0, extreme_img)]
    )
    zoom_calls = 0

    def mock_zoom(start_sec: float, duration_sec: float) -> list[ExtractedFrame]:
        nonlocal zoom_calls
        zoom_calls += 1
        return []

    res = run_two_phase_aggregation(frames, ExtremeSegmentsClassifier(), cfg, zoom_extractor=mock_zoom, batch_size=8)
    assert res.early_stopped is True
    assert res.zoomed_regions_count == 0
    assert zoom_calls == 0
    assert len(res.all_scored_frames) == 12
    assert len(res.candidate_segments) == 2
    assert res.candidate_segments[0].start_sec == 0.0
    assert res.candidate_segments[1].start_sec == 10.0


def test_scratch_manager_three_layer_cleanup(tmp_path: Path) -> None:
    mgr = JobScratchManager(tmp_path / "aegis_jobs", stale_ttl_sec=600)
    stale_dir = mgr.root_dir / "old_job"
    stale_dir.mkdir(parents=True)
    (stale_dir / "stale.mp4").write_bytes(b"123")
    old_time = time.time() - 1200
    os.utime(stale_dir, (old_time, old_time))

    # Creating a new job automatically sweeps stale_dir (Layer 3).
    active_dir = mgr.create_job_dir("job_1")
    (active_dir / "input.mp4").write_bytes(b"456")
    assert not stale_dir.exists()
    assert active_dir.exists()

    # Layer 1 cleanup removes active_dir.
    mgr.cleanup_job_dir(active_dir)
    assert not active_dir.exists()

    # Layer 2 startup sweep removes everything.
    (mgr.root_dir / "crash_leftover").mkdir(parents=True)
    assert mgr.cleanup_all_jobs() == 1
