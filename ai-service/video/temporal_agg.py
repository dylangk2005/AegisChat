"""Tổng hợp điểm video 2 pha (Pha 1 mini-batch -> Pha 2 quét tinh vùng nghi ngờ -> Sliding Window W=3).

Công thức (F09):
    S_window(i) = 0.6 * max_{j in [i, i+W-1]} S_viol(f_j) + 0.4 * avg_{j in [i, i+W-1]} S_viol(f_j), với W = min(3, K)
    S_video     = max(max_i S_window(i), 0.85 * max_j S_viol(f_j))

Vì sao phải loại khung nhiễu TRƯỚC khi tính S_video:
    Sàn ``0.85 * max(S_viol)`` khiến chỉ một khung nhận nhầm 0.92 cũng cho S_video >= 0.78, nên riêng
    công thức không thể cứu video khỏi bị ẩn oan. Pha 2 vì vậy đóng vai trò xác nhận: khung nghi ngờ
    chỉ được vào chuỗi tính điểm khi quét tinh 3-4 fps quanh nó cũng thấy dấu hiệu vi phạm.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable

from schemas import ClassProbabilities, GlobalConfigPayload, ModerationClass, ViolationClass
from video.ffmpeg_extractor import ExtractedFrame
from vision.onnx_classifier import VisionClassifierProtocol
from xai.dynamic_threshold import compute_violation_score

ZOOM_RADIUS_SEC = 1.5
# Ở 3.5 fps, một khung nhiễu lẻ chỉ lọt vào tối đa 1 mẫu quét tinh; từ 2 mẫu trở lên là vi phạm kéo dài thật.
MIN_CONFIRMING_ZOOM_FRAMES = 2
# Quá ít mẫu quét tinh (video rất ngắn, FFmpeg lỗi) thì chưa đủ bằng chứng để bác bỏ khung nghi ngờ.
MIN_ZOOM_FRAMES_TO_REJECT = 3


@dataclass
class ScoredFrame:
    """Single video frame paired with classifier probabilities and S_viol."""

    frame: ExtractedFrame
    probs: ClassProbabilities
    s_viol: float
    predicted_class: ModerationClass
    dominant_violation_class: ViolationClass | None


@dataclass
class SegmentSummary:
    """Aggregated suspicious/violated segment ready for dynamic thresholding."""

    start_sec: float
    end_sec: float
    max_score: float
    predicted_class: ModerationClass
    peak_frame: ScoredFrame


@dataclass
class TemporalAggregationResult:
    """Complete 2-phase video scoring result independent of sender trust_score."""

    s_video: float
    early_stopped: bool
    zoomed_regions_count: int
    peak_frame: ScoredFrame
    all_scored_frames: list[ScoredFrame]
    candidate_segments: list[SegmentSummary]
    rejected_noise_frames: list[ScoredFrame] = field(default_factory=list)


def compute_sliding_window_score(scores: list[float], window_size: int = 3) -> float:
    """Compute ``S_video`` using sliding window ``W = min(window_size, len(scores))``."""
    if not scores:
        return 0.0
    k = len(scores)
    w = min(window_size, k)
    window_scores: list[float] = []
    for i in range(0, k - w + 1):
        chunk = scores[i : i + w]
        w_score = 0.6 * max(chunk) + 0.4 * (sum(chunk) / w)
        window_scores.append(w_score)
    return round(max(max(window_scores), 0.85 * max(scores)), 4)


def _score_batch(
    frames: list[ExtractedFrame],
    classifier: VisionClassifierProtocol,
    config: GlobalConfigPayload,
) -> list[ScoredFrame]:
    probs_list = classifier.predict_batch_probs([f.frame_rgb for f in frames])
    scored: list[ScoredFrame] = []
    for frame, probs in zip(frames, probs_list):
        s_viol, pred_cls, dom_viol = compute_violation_score(probs, config)
        scored.append(
            ScoredFrame(
                frame=frame,
                probs=probs,
                s_viol=s_viol,
                predicted_class=pred_cls,
                dominant_violation_class=dom_viol,
            )
        )
    return scored


def _merge_suspicious_windows(timestamps: list[float], radius_sec: float = 1.5) -> list[tuple[float, float]]:
    """Merge overlapping zoom intervals ``[t - 1.5, t + 1.5]`` cleanly."""
    if not timestamps:
        return []
    intervals = sorted((max(0.0, t - radius_sec), t + radius_sec) for t in timestamps)
    merged: list[tuple[float, float]] = [intervals[0]]
    for start, end in intervals[1:]:
        prev_start, prev_end = merged[-1]
        if start <= prev_end:
            merged[-1] = (prev_start, max(prev_end, end))
        else:
            merged.append((start, end))
    return merged


def _split_confirmed_and_noise(
    phase1_scored: list[ScoredFrame],
    zoomed_frames: list[ScoredFrame],
    suspicious_score: float,
) -> tuple[list[ScoredFrame], list[ScoredFrame]]:
    """Separate frames confirmed by Phase 2 from isolated misclassified frames.

    A suspicious frame is rejected only when Phase 2 sampled its neighbourhood densely enough and
    found fewer than ``MIN_CONFIRMING_ZOOM_FRAMES`` suspicious samples. Missing evidence keeps the frame.

    Returns:
        ``(confirmed_frames, noise_frames)``, both sorted by timestamp.
    """
    confirmed: list[ScoredFrame] = []
    noise: list[ScoredFrame] = []
    for item in sorted(phase1_scored + zoomed_frames, key=lambda x: x.frame.timestamp_sec):
        if item.s_viol < suspicious_score:
            confirmed.append(item)
            continue
        ts = item.frame.timestamp_sec
        nearby = [z for z in zoomed_frames if abs(z.frame.timestamp_sec - ts) <= ZOOM_RADIUS_SEC]
        supporting = sum(1 for z in nearby if z.s_viol >= suspicious_score)
        if len(nearby) >= MIN_ZOOM_FRAMES_TO_REJECT and supporting < MIN_CONFIRMING_ZOOM_FRAMES:
            noise.append(item)
        else:
            confirmed.append(item)
    return confirmed, noise


def run_two_phase_aggregation(
    phase1_frames: list[ExtractedFrame],
    classifier: VisionClassifierProtocol,
    config: GlobalConfigPayload,
    zoom_extractor: Callable[[float, float], list[ExtractedFrame]] | None = None,
    batch_size: int = 8,
    zoom_trigger_score: float = 0.30,
    extreme_stop_score: float = 0.90,
) -> TemporalAggregationResult:
    """Run Phase 1 mini-batches (with batch Early Stop) + Phase 2 dense Zoom-in + W=3."""
    if not phase1_frames:
        raise ValueError("phase1_frames cannot be empty")

    phase1_scored: list[ScoredFrame] = []
    early_stopped = False
    consecutive_extreme = 0

    for idx in range(0, len(phase1_frames), batch_size):
        batch = phase1_frames[idx : idx + batch_size]
        batch_scored = _score_batch(batch, classifier, config)
        phase1_scored.extend(batch_scored)

        if not early_stopped:
            for item in batch_scored:
                if item.s_viol >= 0.95:
                    early_stopped = True
                    break
                if item.s_viol >= extreme_stop_score or item.probs.Safe < 0.08:
                    consecutive_extreme += 1
                    if consecutive_extreme >= 2:
                        early_stopped = True
                        break
                else:
                    consecutive_extreme = 0

    suspicious_ts = [item.frame.timestamp_sec for item in phase1_scored if item.s_viol >= zoom_trigger_score]
    zoom_windows = _merge_suspicious_windows(suspicious_ts, radius_sec=ZOOM_RADIUS_SEC)
    # Cap Phase 2 zoom regions to keep CPU bounded on dense videos.
    zoom_windows = zoom_windows[:5]

    zoomed_frames: list[ScoredFrame] = []
    if zoom_extractor is not None and zoom_windows and not early_stopped:
        for start_sec, end_sec in zoom_windows:
            dense = zoom_extractor(start_sec, max(1.0, end_sec - start_sec))
            if dense:
                zoomed_frames.extend(_score_batch(dense, classifier, config))

    combined, noise_frames = _split_confirmed_and_noise(phase1_scored, zoomed_frames, zoom_trigger_score)
    scores = [item.s_viol for item in combined]
    s_video = compute_sliding_window_score(scores, window_size=3)
    peak_frame = max(combined, key=lambda item: item.s_viol)

    # Group contiguous frames >= 0.20 (above lowest possible dynamic theta_blur) into segments.
    candidate_segments: list[SegmentSummary] = []
    current_group: list[ScoredFrame] = []
    for item in combined:
        if item.s_viol >= 0.20:
            if not current_group or (item.frame.timestamp_sec - current_group[-1].frame.timestamp_sec) <= 2.5:
                current_group.append(item)
            else:
                seg_peak = max(current_group, key=lambda x: x.s_viol)
                candidate_segments.append(
                    SegmentSummary(
                        start_sec=current_group[0].frame.timestamp_sec,
                        end_sec=current_group[-1].frame.timestamp_sec,
                        max_score=seg_peak.s_viol,
                        predicted_class=seg_peak.dominant_violation_class or seg_peak.predicted_class,
                        peak_frame=seg_peak,
                    )
                )
                current_group = [item]
    if current_group:
        seg_peak = max(current_group, key=lambda x: x.s_viol)
        candidate_segments.append(
            SegmentSummary(
                start_sec=current_group[0].frame.timestamp_sec,
                end_sec=current_group[-1].frame.timestamp_sec,
                max_score=seg_peak.s_viol,
                predicted_class=seg_peak.dominant_violation_class or seg_peak.predicted_class,
                peak_frame=seg_peak,
            )
        )

    return TemporalAggregationResult(
        s_video=s_video,
        early_stopped=early_stopped,
        zoomed_regions_count=len(zoom_windows) if (zoom_extractor is not None and not early_stopped) else 0,
        peak_frame=peak_frame,
        all_scored_frames=combined,
        candidate_segments=candidate_segments,
        rejected_noise_frames=noise_frames,
    )
