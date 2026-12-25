"""Plugin kiểm duyệt ẢNH kết hợp Redis SHA-256 cache, MobileNetV3 (ONNX/Mock), Dynamic Threshold, Uncertainty và Grad-CAM++."""

from __future__ import annotations

import time

from core.base_plugin import BaseModerationPlugin, ModerationContext
from core.redis_sha256_cache import RedisSha256Cache, sha256_hex
from retrain.model_registry_loader import ModelRegistryLoader
from schemas import ClassProbabilities, MediaType, ModerationResult
from vision.onnx_classifier import VisionClassifierProtocol
from vision.preprocess import decode_to_rgb_array
from xai.dynamic_threshold import evaluate_dynamic_decision
from xai.gradcam_engine import GradCamEngine
from xai.uncertainty_metrics import evaluate_uncertainty

_CLASS_INDEX = {
    "Safe": 0,
    "Blood_Gore": 1,
    "Weapon_Threat": 2,
    "Fighting_Assault": 3,
}


class ImageModerationPlugin(BaseModerationPlugin):
    """Handles ``IMAGE`` moderation jobs with content-invariant Redis caching."""

    def __init__(
        self,
        classifier: VisionClassifierProtocol,
        redis_cache: RedisSha256Cache,
        gradcam_engine: GradCamEngine,
        registry_loader: ModelRegistryLoader,
    ) -> None:
        self.classifier = classifier
        self.redis_cache = redis_cache
        self.gradcam_engine = gradcam_engine
        self.registry_loader = registry_loader

    def can_handle(self, media_type: MediaType | str) -> bool:
        return str(media_type).upper() == "IMAGE"

    def analyze(self, media_bytes: bytes, context: ModerationContext) -> ModerationResult:
        """Phân tích byte ảnh qua 4 bước và trả về {@link ModerationResult}."""
        t0 = time.perf_counter()
        # [Bước 1] Giải mã ảnh sớm để chặn file hỏng gây nhiễm bẩn cache
        decode_to_rgb_array(media_bytes)

        # [Bước 2] [SECURITY] Tra Redis theo khóa SHA-256 + phiên bản model; bỏ qua suy luận nếu Cache Hit
        digest = sha256_hex(media_bytes)
        model_version = self.registry_loader.active_version or context.active_model_version
        cached = self.redis_cache.get_raw_entry(digest, model_version)

        cache_hit = False
        gradcam_key: str | None = None
        bbox: list[int] | None = None

        if cached and isinstance(cached.get("probs"), dict):
            cache_hit = True
            probs = ClassProbabilities.model_validate(cached["probs"])
            gradcam_key = cached.get("gradcam_key")
            bbox = cached.get("bbox")
        else:
            probs = self.classifier.predict_probs(media_bytes)

        # [Bước 3] Áp dụng Dynamic Threshold theo TrustScore người gửi và đo mức độ bất định
        decision = evaluate_dynamic_decision(probs, context.sender_trust_score, context.global_config)
        uncertainty = evaluate_uncertainty(probs, context.global_config)

        # [Bước 4] Sinh bản đồ nhiệt Grad-CAM++ khi ảnh nghi ngờ hoặc AI bất định (kể cả khi Cache Hit nhưng chưa có heatmap)
        if decision.action != "SAFE" or uncertainty.is_uncertain:
            if not gradcam_key:
                target_cls = decision.dominant_violation_class or decision.predicted_class
                cam_out = self.gradcam_engine.generate_and_upload(
                    image_bytes=media_bytes,
                    object_key=f"{context.message_id}_cam.webp",
                    target_class_idx=_CLASS_INDEX.get(target_cls, 1),
                    upload=True,
                )
                gradcam_key = cam_out.gradcam_key
                bbox = cam_out.activation_bbox
                self.redis_cache.set_raw_entry(
                    digest,
                    model_version,
                    {
                        "probs": probs.model_dump(),
                        "gradcam_key": gradcam_key,
                        "bbox": bbox,
                    },
                )
        elif not cache_hit:
            self.redis_cache.set_raw_entry(
                digest,
                model_version,
                {"probs": probs.model_dump(), "gradcam_key": None, "bbox": None},
            )

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return ModerationResult(
            messageId=context.message_id,
            mediaType="IMAGE",
            sha256=digest,
            cacheHit=cache_hit,
            action=decision.action,
            predictedClass=decision.predicted_class,
            dominantViolationClass=decision.dominant_violation_class,
            probs=probs,
            violationScore=decision.violation_score,
            dynamicThetaBlur=decision.dynamic_theta_blur,
            dynamicThetaBlock=decision.dynamic_theta_block,
            entropy=uncertainty.entropy,
            margin=uncertainty.margin,
            isUncertain=uncertainty.is_uncertain,
            gradcamKey=gradcam_key,
            targetLayer=self.gradcam_engine.target_layer,
            bbox=bbox,
            videoAnalysis=None,
            modelVersion=model_version,
            latencyMs=latency_ms,
        )
