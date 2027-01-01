"""Unit tests for 2-phase Video pipeline (Grid Motion Diff 4x4, Zoom-in, Early Stop, /tmp cleanup)."""

from __future__ import annotations

import os
import shutil
import subprocess
import time
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest

from core.base_plugin import InvalidMediaException, ModerationContext
from schemas import ClassProbabilities, GlobalConfigPayload
from video import video_plugin as video_plugin_module
from video.ffmpeg_extractor import (
    ExtractedFrame,
    JobScratchManager,
    extract_phase1_keyframes,
    extract_phase2_zoom,
    probe_duration_sec,
)
from video.motion_filter import filter_static_frames
from video.temporal_agg import run_two_phase_aggregation
from video.video_plugin import VideoModerationPlugin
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
    assert [f.frame.timestamp_sec for f in res.rejected_noise_frames] == [2.0]
    assert res.peak_frame.frame.timestamp_sec != 2.0
    assert res.s_video < cfg.baseThetaBlur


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


SAFE_RGB = np.zeros((64, 64, 3), dtype=np.uint8)
SAFE_RGB[:, :, 1] = 160
RED_RGB = np.zeros((64, 64, 3), dtype=np.uint8)
RED_RGB[:, :, 0] = 230


class RedIsBloodClassifier:
    """Chỉ nhìn màu đỏ nên không phụ thuộc phiên bản codec như hash của ``MockClassifier``."""

    def __init__(self) -> None:
        self.calls = 0

    def predict_batch_probs(self, items) -> list[ClassProbabilities]:
        self.calls += 1
        return [
            ClassProbabilities(Safe=0.10, Blood_Gore=0.80, Weapon_Threat=0.05, Fighting_Assault=0.05)
            if arr[:, :, 0].mean() > 150
            else ClassProbabilities(Safe=0.95, Blood_Gore=0.02, Weapon_Threat=0.02, Fighting_Assault=0.01)
            for arr in items
        ]


def _noise_scenario(zoom_images: list[np.ndarray]):
    return run_two_phase_aggregation(
        [_frame(0.0, SAFE_RGB), _frame(2.0, RED_RGB), _frame(4.0, SAFE_RGB)],
        RedIsBloodClassifier(),
        GlobalConfigPayload(),
        zoom_extractor=lambda start, _dur: [
            _frame(round(start + i * 0.3, 2), img) for i, img in enumerate(zoom_images)
        ],
    )


def test_noise_also_rejected_when_zoom_resamples_the_same_bad_frame() -> None:
    res = _noise_scenario([SAFE_RGB, SAFE_RGB, RED_RGB, SAFE_RGB, SAFE_RGB])
    assert len(res.rejected_noise_frames) == 2
    assert res.candidate_segments == []


def test_violation_confirmed_by_zoom_is_kept() -> None:
    res = _noise_scenario([SAFE_RGB, SAFE_RGB, RED_RGB, RED_RGB, SAFE_RGB])
    assert res.rejected_noise_frames == []
    assert res.peak_frame.s_viol >= 0.90
    assert len(res.candidate_segments) == 1


@pytest.mark.parametrize("zoom_images", [[], [SAFE_RGB, SAFE_RGB]])
def test_suspicious_frame_kept_when_zoom_has_too_little_evidence(zoom_images) -> None:
    res = _noise_scenario(zoom_images)
    assert res.rejected_noise_frames == []
    assert res.peak_frame.frame.timestamp_sec == 2.0


class FakeCache:
    def __init__(self) -> None:
        self.store: dict = {}

    def get_raw_entry(self, sha256, model_version):
        return self.store.get((sha256, model_version))

    def set_raw_entry(self, sha256, model_version, payload, ttl_sec=None) -> None:
        self.store[(sha256, model_version)] = payload


class FakeMinio:
    def upload_bytes(self, bucket, object_key, data, content_type) -> str:
        return f"{bucket}/{object_key}"


class FakeGradCam:
    target_layer = "features.16.0"

    def generate_and_upload(self, image_bytes, object_key, target_class_idx, upload):
        return SimpleNamespace(gradcam_key=f"gradcam-heatmaps/{object_key}", activation_bbox=[0, 0, 1, 1])


def _plugin(tmp_path: Path) -> VideoModerationPlugin:
    settings = SimpleNamespace(
        resolved_video_temp_dir=tmp_path / "aegis_jobs",
        video_max_duration_sec=60,
        minio_bucket_video_evidence="video-evidence-frames",
    )
    return VideoModerationPlugin(
        classifier=RedIsBloodClassifier(),
        redis_cache=FakeCache(),
        gradcam_engine=FakeGradCam(),
        registry_loader=SimpleNamespace(active_version="v1.0.0"),
        minio_client=FakeMinio(),
        settings=settings,
    )


def _context(trust: int = 100) -> ModerationContext:
    return ModerationContext("msg1", "room1", "user1", "raw-media/x.mp4", trust, "v1.0.0", GlobalConfigPayload())


def _patch_extractors(monkeypatch, phase1: list[ExtractedFrame], zoom: list[ExtractedFrame]) -> None:
    monkeypatch.setattr(video_plugin_module, "extract_phase1_keyframes", lambda *_a, **_k: phase1)
    monkeypatch.setattr(video_plugin_module, "extract_phase2_zoom", lambda *_a, **_k: zoom)


def test_plugin_single_noise_frame_is_safe_on_miss_and_on_cache_hit(monkeypatch, tmp_path: Path) -> None:
    _patch_extractors(
        monkeypatch,
        [_frame(0.0, SAFE_RGB), _frame(2.0, RED_RGB), _frame(4.0, SAFE_RGB)],
        [_frame(0.5 + i * 0.3, SAFE_RGB) for i in range(10)],
    )
    plugin = _plugin(tmp_path)
    miss = plugin.analyze(b"video", _context())
    hit = plugin.analyze(b"video", _context())
    assert (miss.cacheHit, hit.cacheHit) == (False, True)
    for result in (miss, hit):
        assert result.action == "SAFE"
        assert result.videoAnalysis.violated_segments == []
    assert list((tmp_path / "aegis_jobs").iterdir()) == []


def test_plugin_sustained_violation_is_blocked_with_evidence(monkeypatch, tmp_path: Path) -> None:
    _patch_extractors(
        monkeypatch,
        [_frame(0.0, SAFE_RGB), _frame(2.0, RED_RGB), _frame(4.0, SAFE_RGB)],
        [_frame(1.4 + i * 0.3, RED_RGB) for i in range(5)],
    )
    plugin = _plugin(tmp_path)
    for result in (plugin.analyze(b"video", _context()), plugin.analyze(b"video", _context())):
        assert result.action == "BLOCKED"
        assert result.dominantViolationClass == "Blood_Gore"
        segments = result.videoAnalysis.violated_segments
        assert len(segments) == 1
        assert segments[0].evidence_frame_key and segments[0].gradcam_key


def test_plugin_uses_s_video_not_peak_frame_for_action(monkeypatch, tmp_path: Path) -> None:
    # Pha 2 không cắt được khung nên khung đỏ được giữ lại: peak 0.92 vượt ngưỡng chặn 0.80,
    # nhưng điểm toàn video S_video = 0.85 * 0.92 = 0.782 chỉ tới mức che mờ.
    _patch_extractors(monkeypatch, [_frame(0.0, SAFE_RGB), _frame(2.0, RED_RGB), _frame(4.0, SAFE_RGB)], [])
    plugin = _plugin(tmp_path)
    result = plugin.analyze(b"video", _context())
    assert result.violationScore == pytest.approx(0.782, abs=1e-3)
    assert result.action == "BLURRED"
    # Uy tín 70 làm ngưỡng chặn co xuống 0.758, cùng entry cache đó phải thành BLOCKED.
    assert plugin.analyze(b"video", _context(trust=70)).action == "BLOCKED"


def test_plugin_rescans_cache_entry_written_by_old_scoring(monkeypatch, tmp_path: Path) -> None:
    _patch_extractors(monkeypatch, [_frame(0.0, SAFE_RGB)], [])
    plugin = _plugin(tmp_path)
    plugin.analyze(b"video", _context())
    next(iter(plugin.redis_cache.store.values()))["video_raw"].pop("s_video")
    assert plugin.analyze(b"video", _context()).cacheHit is False
    assert plugin.classifier.calls == 2


needs_ffmpeg = pytest.mark.skipif(
    shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None,
    reason="Cần cài FFmpeg (winget install Gyan.FFmpeg)",
)


def _make_video(path: Path, seconds: float, red: str | None = None, extra: list[str] | None = None) -> Path:
    """Tạo video đen 30 fps; ``red`` là biểu thức thời gian FFmpeg cho đoạn chuyển đỏ."""
    vf = f"drawbox=color=red:t=fill:enable='{red}'" if red else "null"
    codec = ["-c:v", "libvpx", "-deadline", "realtime"] if path.suffix == ".webm" else ["-c:v", "libx264"]
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=black:s=128x128:r=30:d={seconds}",
         "-vf", vf, *codec, "-pix_fmt", "yuv420p", "-force_key_frames", "expr:gte(t,n_forced*1)",
         *(extra or []), str(path)],
        check=True,
    )
    return path


@needs_ffmpeg
def test_ffmpeg_extracts_keyframes_and_zoom_with_real_timestamps(tmp_path: Path) -> None:
    video = _make_video(tmp_path / "clip.mp4", 6)
    assert [f.timestamp_sec for f in extract_phase1_keyframes(video)] == [0.0, 1.0, 2.0, 3.0, 4.0, 5.0]
    zoom = extract_phase2_zoom(video, start_sec=2.0, window_sec=3.0)
    assert 9 <= len(zoom) <= 12
    assert 2.0 <= zoom[0].timestamp_sec and zoom[-1].timestamp_sec <= 5.0


@needs_ffmpeg
def test_ffmpeg_fills_gap_when_video_has_single_keyframe(tmp_path: Path) -> None:
    video = _make_video(tmp_path / "one_shot.mp4", 6, extra=["-force_key_frames", "0", "-g", "999"])
    frames = extract_phase1_keyframes(video)
    gaps = [b.timestamp_sec - a.timestamp_sec for a, b in zip(frames, frames[1:])]
    assert len(frames) >= 4 and max(gaps) <= 2.0


@needs_ffmpeg
def test_probe_rejects_too_long_and_corrupt_video(tmp_path: Path) -> None:
    with pytest.raises(InvalidMediaException, match="exceeds"):
        probe_duration_sec(_make_video(tmp_path / "long.mp4", 62))
    corrupt = tmp_path / "corrupt.mp4"
    corrupt.write_bytes(b"not a video")
    with pytest.raises(InvalidMediaException):
        probe_duration_sec(corrupt)


@needs_ffmpeg
def test_probe_measures_webm_without_duration_header(tmp_path: Path) -> None:
    live = ["-f", "webm", "-live", "1"]
    assert probe_duration_sec(_make_video(tmp_path / "ok.webm", 5, extra=live)) == pytest.approx(5, abs=0.2)
    with pytest.raises(InvalidMediaException, match="exceeds"):
        probe_duration_sec(_make_video(tmp_path / "long.webm", 62, extra=live))


@needs_ffmpeg
@pytest.mark.parametrize(
    ("red", "expected_action"),
    [("eq(n,60)", "SAFE"), ("between(t,1.5,3.5)", "BLOCKED")],
    ids=["one_bad_frame", "two_seconds_of_violence"],
)
def test_plugin_end_to_end_on_real_mp4(tmp_path: Path, red: str, expected_action: str) -> None:
    video = _make_video(tmp_path / "clip.mp4", 6, red=red)
    result = _plugin(tmp_path).analyze(video.read_bytes(), _context())
    assert result.videoAnalysis.zoomed_regions_count == 1 or result.videoAnalysis.early_stopped
    assert result.action == expected_action
    assert list((tmp_path / "aegis_jobs").iterdir()) == []


@needs_ffmpeg
def test_plugin_cleans_temp_dir_when_video_is_corrupt(tmp_path: Path) -> None:
    with pytest.raises(InvalidMediaException):
        _plugin(tmp_path).analyze(b"not a video", _context())
    assert list((tmp_path / "aegis_jobs").iterdir()) == []
