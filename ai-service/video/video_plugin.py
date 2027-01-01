"""Plugin kiểm duyệt VIDEO 2 pha (zone Nam): FFmpeg 1fps -> Lọc Grid Motion 4x4 -> Quét tinh 4fps -> Temporal Window -> MinIO."""

from __future__ import annotations

import logging
import time
from io import BytesIO

from PIL import Image

from core.base_plugin import BaseModerationPlugin, ModerationContext
from core.config import Settings, get_settings
from core.minio_client import MinioStorageClient
from core.redis_sha256_cache import RedisSha256Cache, sha256_hex
from retrain.model_registry_loader import ModelRegistryLoader
from schemas import ClassProbabilities, MediaType, ModerationAction, ModerationResult, VideoAnalysis, ViolatedSegment
from video.ffmpeg_extractor import (
    JobScratchManager,
    extract_phase1_keyframes,
    extract_phase2_zoom,
)
from video.motion_filter import filter_static_frames
from video.temporal_agg import run_two_phase_aggregation
from vision.onnx_classifier import VisionClassifierProtocol
from xai.dynamic_threshold import ThresholdDecision, evaluate_dynamic_decision
from xai.gradcam_engine import GradCamEngine
from xai.uncertainty_metrics import evaluate_uncertainty

logger = logging.getLogger(__name__)

_CLASS_INDEX = {
    "Safe": 0,
    "Blood_Gore": 1,
    "Weapon_Threat": 2,
    "Fighting_Assault": 3,
}


def _rgb_to_webp_bytes(frame_rgb) -> bytes:
    buf = BytesIO()
    Image.fromarray(frame_rgb).save(buf, format="WEBP", quality=85)
    return buf.getvalue()


def resolve_video_action(
    s_video: float,
    peak_decision: ThresholdDecision,
    sender_trust_score: int,
) -> ModerationAction:
    """Chọn action theo điểm toàn video ``S_video`` thay vì theo riêng khung nặng nhất (F09).

    ``S_video`` không bao giờ vượt S_viol của peak frame, nên action chỉ có thể giữ nguyên hoặc nhẹ đi.
    Luật phân cấp chặn cứng theo nhãn vẫn lấy từ ``evaluate_dynamic_decision`` (zone Hải).
    """
    if peak_decision.action == "SAFE" or s_video < peak_decision.dynamic_theta_blur:
        return "SAFE"
    if s_video >= peak_decision.dynamic_theta_block:
        return peak_decision.action
    return "PREMOD_HOLD" if sender_trust_score < 50 else "BLURRED"


class VideoModerationPlugin(BaseModerationPlugin):
    """Handles ``VIDEO`` moderation jobs with 2-phase extraction and raw SHA-256 cache."""

    def __init__(
        self,
        classifier: VisionClassifierProtocol,
        redis_cache: RedisSha256Cache,
        gradcam_engine: GradCamEngine,
        registry_loader: ModelRegistryLoader,
        minio_client: MinioStorageClient | None = None,
        settings: Settings | None = None,
    ) -> None:
        self.classifier = classifier
        self.redis_cache = redis_cache
        self.gradcam_engine = gradcam_engine
        self.registry_loader = registry_loader
        self.minio_client = minio_client
        self.settings = settings or get_settings()
        self.scratch = JobScratchManager(self.settings.resolved_video_temp_dir)

    def can_handle(self, media_type: MediaType | str) -> bool:
        return str(media_type).upper() == "VIDEO"

    def analyze(self, media_bytes: bytes, context: ModerationContext) -> ModerationResult:
        """Phân tích video theo pipeline 2 pha và luôn dọn thư mục tạm sau khi xong."""
        t0 = time.perf_counter()
        # [Bước 1] Tra cache thô theo SHA-256 + active_model_version (tính lại ngưỡng theo TrustScore mới nhất)
        digest = sha256_hex(media_bytes)
        model_version = self.registry_loader.active_version or context.active_model_version
        cached = self.redis_cache.get_raw_entry(digest, model_version)

        cache_hit = False
        gradcam_key: str | None = None
        bbox: list[int] | None = None
        evidence_key: str | None = None

        # Entry cũ không có s_video được chấm theo peak frame đơn lẻ: coi như cache miss để chấm lại.
        if (
            cached
            and isinstance(cached.get("probs"), dict)
            and isinstance(cached.get("video_raw"), dict)
            and "s_video" in cached["video_raw"]
        ):
            cache_hit = True
            probs = ClassProbabilities.model_validate(cached["probs"])
            vraw = cached["video_raw"]
            gradcam_key = cached.get("gradcam_key")
            bbox = cached.get("bbox")
            evidence_key = cached.get("evidence_frame_key")
            s_video = float(vraw["s_video"])

            decision = evaluate_dynamic_decision(probs, context.sender_trust_score, context.global_config)
            action = resolve_video_action(s_video, decision, context.sender_trust_score)
            uncertainty = evaluate_uncertainty(probs, context.global_config)

            raw_segments = vraw.get("candidate_segments", [])
            violated_segments = [
                ViolatedSegment(
                    start_sec=seg["start_sec"],
                    end_sec=seg["end_sec"],
                    max_score=seg["max_score"],
                    predicted_class=seg["predicted_class"],
                    evidence_frame_key=seg.get("evidence_frame_key") or evidence_key,
                    gradcam_key=seg.get("gradcam_key") or gradcam_key,
                )
                for seg in raw_segments
                if seg["max_score"] >= decision.dynamic_theta_blur
            ]
            video_analysis = VideoAnalysis(
                total_extracted_frames=vraw["total_extracted_frames"],
                unique_frames_after_filter=vraw["unique_frames_after_filter"],
                dedup_saved_ratio=vraw["dedup_saved_ratio"],
                zoomed_regions_count=vraw["zoomed_regions_count"],
                early_stopped=vraw["early_stopped"],
                peak_timestamp_sec=vraw["peak_timestamp_sec"],
                violated_segments=violated_segments,
            )
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            return ModerationResult(
                messageId=context.message_id,
                mediaType="VIDEO",
                sha256=digest,
                cacheHit=cache_hit,
                action=action,
                predictedClass=decision.predicted_class,
                dominantViolationClass=decision.dominant_violation_class,
                probs=probs,
                violationScore=s_video,
                dynamicThetaBlur=decision.dynamic_theta_blur,
                dynamicThetaBlock=decision.dynamic_theta_block,
                entropy=uncertainty.entropy,
                margin=uncertainty.margin,
                isUncertain=uncertainty.is_uncertain,
                gradcamKey=gradcam_key,
                targetLayer=self.gradcam_engine.target_layer,
                bbox=bbox,
                videoAnalysis=video_analysis,
                modelVersion=model_version,
                latencyMs=latency_ms,
            )

        # Cache miss -> download once to /tmp/aegis_jobs/{job_id}/ and process 2 phases.
        job_dir = self.scratch.create_job_dir(context.message_id)
        try:
            video_path = job_dir / "input_video.mp4"
            video_path.write_bytes(media_bytes)

            phase1_raw = extract_phase1_keyframes(
                video_path,
                max_duration_sec=self.settings.video_max_duration_sec,
            )
            kept_frames, saved_ratio = filter_static_frames(phase1_raw)

            agg = run_two_phase_aggregation(
                phase1_frames=kept_frames,
                classifier=self.classifier,
                config=context.global_config,
                zoom_extractor=lambda start, dur: extract_phase2_zoom(video_path, start, dur),
            )
            peak = agg.peak_frame
            probs = peak.probs
            s_video = agg.s_video
            decision = evaluate_dynamic_decision(probs, context.sender_trust_score, context.global_config)
            action = resolve_video_action(s_video, decision, context.sender_trust_score)
            if agg.rejected_noise_frames:
                logger.info(
                    "Video %s: bo qua %d khung nhieu khong duoc Pha 2 xac nhan tai %s",
                    context.message_id,
                    len(agg.rejected_noise_frames),
                    [f.frame.timestamp_sec for f in agg.rejected_noise_frames],
                )
            uncertainty = evaluate_uncertainty(probs, context.global_config)

            should_explain = action != "SAFE" or uncertainty.is_uncertain
            if should_explain and self.minio_client is not None:
                peak_webp = _rgb_to_webp_bytes(peak.frame.frame_rgb)
                ts_label = int(round(peak.frame.timestamp_sec))
                evidence_key = self.minio_client.upload_bytes(
                    bucket=self.settings.minio_bucket_video_evidence,
                    object_key=f"{context.message_id}_t{ts_label}.webp",
                    data=peak_webp,
                    content_type="image/webp",
                )
                target_cls = decision.dominant_violation_class or decision.predicted_class
                cam_out = self.gradcam_engine.generate_and_upload(
                    image_bytes=peak_webp,
                    object_key=f"{context.message_id}_t{ts_label}_cam.webp",
                    target_class_idx=_CLASS_INDEX.get(target_cls, 1),
                    upload=True,
                )
                gradcam_key = cam_out.gradcam_key
                bbox = cam_out.activation_bbox

            violated_segments: list[ViolatedSegment] = []
            cached_candidate_segments: list[dict] = []
            for seg_idx, seg in enumerate(agg.candidate_segments):
                seg_ev_key = evidence_key
                seg_cam_key = gradcam_key
                if should_explain and self.minio_client is not None:
                    if abs(seg.peak_frame.frame.timestamp_sec - peak.frame.timestamp_sec) > 0.05:
                        seg_webp = _rgb_to_webp_bytes(seg.peak_frame.frame.frame_rgb)
                        seg_ts = int(round(seg.peak_frame.frame.timestamp_sec))
                        seg_ev_key = self.minio_client.upload_bytes(
                            bucket=self.settings.minio_bucket_video_evidence,
                            object_key=f"{context.message_id}_seg{seg_idx}_t{seg_ts}.webp",
                            data=seg_webp,
                            content_type="image/webp",
                        )
                        seg_cam = self.gradcam_engine.generate_and_upload(
                            image_bytes=seg_webp,
                            object_key=f"{context.message_id}_seg{seg_idx}_t{seg_ts}_cam.webp",
                            target_class_idx=_CLASS_INDEX.get(seg.predicted_class, 1),
                            upload=True,
                        )
                        seg_cam_key = seg_cam.gradcam_key

                cached_candidate_segments.append(
                    {
                        "start_sec": seg.start_sec,
                        "end_sec": seg.end_sec,
                        "max_score": seg.max_score,
                        "predicted_class": seg.predicted_class,
                        "evidence_frame_key": seg_ev_key,
                        "gradcam_key": seg_cam_key,
                    }
                )
                if seg.max_score >= decision.dynamic_theta_blur:
                    violated_segments.append(
                        ViolatedSegment(
                            start_sec=seg.start_sec,
                            end_sec=seg.end_sec,
                            max_score=seg.max_score,
                            predicted_class=seg.predicted_class,
                            evidence_frame_key=seg_ev_key,
                            gradcam_key=seg_cam_key,
                        )
                    )

            self.redis_cache.set_raw_entry(
                digest,
                model_version,
                {
                    "probs": probs.model_dump(),
                    "gradcam_key": gradcam_key,
                    "bbox": bbox,
                    "evidence_frame_key": evidence_key,
                    "video_raw": {
                        "s_video": s_video,
                        "total_extracted_frames": len(phase1_raw),
                        "unique_frames_after_filter": len(kept_frames),
                        "dedup_saved_ratio": saved_ratio,
                        "zoomed_regions_count": agg.zoomed_regions_count,
                        "early_stopped": agg.early_stopped,
                        "peak_timestamp_sec": peak.frame.timestamp_sec,
                        "candidate_segments": cached_candidate_segments,
                    },
                },
            )

            video_analysis = VideoAnalysis(
                total_extracted_frames=len(phase1_raw),
                unique_frames_after_filter=len(kept_frames),
                dedup_saved_ratio=saved_ratio,
                zoomed_regions_count=agg.zoomed_regions_count,
                early_stopped=agg.early_stopped,
                peak_timestamp_sec=peak.frame.timestamp_sec,
                violated_segments=violated_segments,
            )
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            return ModerationResult(
                messageId=context.message_id,
                mediaType="VIDEO",
                sha256=digest,
                cacheHit=False,
                action=action,
                predictedClass=decision.predicted_class,
                dominantViolationClass=decision.dominant_violation_class,
                probs=probs,
                violationScore=s_video,
                dynamicThetaBlur=decision.dynamic_theta_blur,
                dynamicThetaBlock=decision.dynamic_theta_block,
                entropy=uncertainty.entropy,
                margin=uncertainty.margin,
                isUncertain=uncertainty.is_uncertain,
                gradcamKey=gradcam_key,
                targetLayer=self.gradcam_engine.target_layer,
                bbox=bbox,
                videoAnalysis=video_analysis,
                modelVersion=model_version,
                latencyMs=latency_ms,
            )
        finally:
            self.scratch.cleanup_job_dir(job_dir)
