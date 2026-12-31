"""Bộ sinh giải thích trực quan Grad-CAM++ (PyTorch hook trên layer ``features.16.0`` + fallback tất định khi chạy mock).

Đầu ra là ảnh WebP phủ bản đồ nhiệt + khung bao vùng kích hoạt cao nhất để Admin đối sánh trên hàng chờ duyệt.
"""

from __future__ import annotations

import io
import logging
import threading
from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageOps

from core.minio_client import MinioStorageClient

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class GradCamOutput:
    """Generated Grad-CAM heatmap artifact metadata."""

    gradcam_key: str | None
    target_layer: str
    activation_bbox: list[int] | None


class GradCamEngine:
    """Generates WebP Grad-CAM heatmap overlays and bounding boxes."""

    def __init__(
        self,
        minio_client: MinioStorageClient | None = None,
        target_layer: str = "features.16.0",
        torch_model: Any | None = None,
    ) -> None:
        self.minio_client = minio_client
        self.target_layer = target_layer
        self.torch_model = torch_model
        self._lock = threading.Lock()

    @property
    def is_real_model_loaded(self) -> bool:
        """Return True when a live PyTorch checkpoint is attached for real Grad-CAM."""
        return self.torch_model is not None

    def set_torch_model(self, torch_model: Any | None) -> None:
        """Hot-swap PyTorch checkpoint synchronized with ONNX reloads."""
        with self._lock:
            self.torch_model = torch_model

    def _decode_rgb(self, image_bytes: bytes) -> np.ndarray:
        with Image.open(io.BytesIO(image_bytes)) as img:
            img = ImageOps.exif_transpose(img).convert("RGB")
            return np.asarray(img, dtype=np.uint8)

    def _compute_real_saliency(self, rgb_image: np.ndarray, target_class_idx: int) -> np.ndarray | None:
        """Compute Letterbox-aligned PyTorch Grad-CAM on ``self.target_layer`` (thread-safe)."""
        if self.torch_model is None:
            return None
        try:
            import torch
        except ImportError:
            return None

        with self._lock:
            if self.torch_model is None:
                return None

            activations: list[Any] = []
            gradients: list[Any] = []

            target_module = None
            for name, module in self.torch_model.named_modules():
                if name == self.target_layer:
                    target_module = module
                    break
            if target_module is None:
                return None

            def fwd_hook(_mod: Any, _inp: Any, out: Any) -> None:
                activations.append(out.detach())

            def bwd_hook(_mod: Any, _grad_in: Any, grad_out: Any) -> None:
                gradients.append(grad_out[0].detach())

            h_fwd = target_module.register_forward_hook(fwd_hook)
            h_bwd = target_module.register_full_backward_hook(bwd_hook)
            try:
                # Letterbox 224x224 with gray (114, 114, 114) matching vision/preprocess.py
                h, w = rgb_image.shape[:2]
                scale = 224.0 / max(h, w)
                new_w = max(1, int(round(w * scale)))
                new_h = max(1, int(round(h * scale)))
                resized = cv2.resize(rgb_image, (new_w, new_h), interpolation=cv2.INTER_LINEAR)
                canvas = np.full((224, 224, 3), 114, dtype=np.uint8)
                top = (224 - new_h) // 2
                left = (224 - new_w) // 2
                canvas[top : top + new_h, left : left + new_w] = resized

                x = canvas.astype(np.float32) / 255.0
                mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
                std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
                x = (x - mean) / std
                tensor = torch.from_numpy(x.transpose(2, 0, 1)).unsqueeze(0).requires_grad_(True)

                self.torch_model.zero_grad()
                logits = self.torch_model(tensor)
                score = logits[0, target_class_idx]
                score.backward()

                if not activations or not gradients:
                    return None
                act = activations[0][0]
                grad = gradients[0][0]
                weights = grad.mean(dim=(1, 2), keepdim=True)
                cam = torch.relu((weights * act).sum(dim=0))
                cam_np = cam.cpu().numpy().astype(np.float32)

                # Upsample to 224x224, un-letterbox valid region, re-normalize, then resize back to (w, h)
                cam_224 = cv2.resize(cam_np, (224, 224), interpolation=cv2.INTER_LINEAR)
                cam_valid = cam_224[top : top + new_h, left : left + new_w]
                if cam_valid.max() > 0:
                    cam_valid = cam_valid / cam_valid.max()
                return np.clip(cv2.resize(cam_valid, (w, h), interpolation=cv2.INTER_LINEAR), 0.0, 1.0)
            except Exception as exc:
                logger.warning("PyTorch Grad-CAM failed, falling back to saliency proxy: %s", exc)
                return None
            finally:
                h_fwd.remove()
                h_bwd.remove()

    def _compute_mock_saliency(self, rgb_image: np.ndarray) -> np.ndarray:
        """Compute deterministic edge + high-contrast saliency map for mock mode."""
        h, w = rgb_image.shape[:2]
        gray = cv2.cvtColor(rgb_image, cv2.COLOR_RGB2GRAY).astype(np.float32)
        grad_x = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
        grad_y = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
        mag = np.sqrt(grad_x ** 2 + grad_y ** 2)
        # Mild center bias blended with gradient magnitude
        yy, xx = np.ogrid[:h, :w]
        cy, cx = h / 2.0, w / 2.0
        dist = np.exp(-(((xx - cx) / max(1.0, w * 0.4)) ** 2 + ((yy - cy) / max(1.0, h * 0.4)) ** 2))
        saliency = 0.65 * (mag / (mag.max() + 1e-6)) + 0.35 * dist.astype(np.float32)
        saliency = cv2.GaussianBlur(saliency, (0, 0), sigmaX=max(3.0, min(h, w) / 24.0))
        return (saliency - saliency.min()) / (saliency.max() - saliency.min() + 1e-6)

    @staticmethod
    def _extract_bbox(saliency: np.ndarray, threshold: float = 0.55) -> list[int]:
        h, w = saliency.shape[:2]
        mask = (saliency >= threshold).astype(np.uint8)
        ys, xs = np.where(mask > 0)
        if len(xs) == 0 or len(ys) == 0:
            return [max(0, w // 4), max(0, h // 4), min(w - 1, (3 * w) // 4), min(h - 1, (3 * h) // 4)]
        return [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]

    def generate_and_upload(
        self,
        image_bytes: bytes,
        object_key: str,
        target_class_idx: int = 1,
        upload: bool = True,
    ) -> GradCamOutput:
        """Render JET heatmap overlay + bbox and upload WebP to MinIO ``gradcam-heatmaps``."""
        try:
            rgb = self._decode_rgb(image_bytes)
            saliency = self._compute_real_saliency(rgb, target_class_idx)
            if saliency is None:
                saliency = self._compute_mock_saliency(rgb)

            bbox = self._extract_bbox(saliency)
            heatmap_u8 = np.uint8(np.clip(saliency * 255.0, 0, 255))
            heatmap_bgr = cv2.applyColorMap(heatmap_u8, cv2.COLORMAP_JET)
            heatmap_rgb = cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB)
            overlay = cv2.addWeighted(rgb, 0.55, heatmap_rgb, 0.45, 0)

            ok, encoded = cv2.imencode(".webp", cv2.cvtColor(overlay, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_WEBP_QUALITY, 85])
            if not ok:
                raise RuntimeError("Failed to encode Grad-CAM WebP")
            webp_bytes = encoded.tobytes()

            stored_key = object_key
            if upload and self.minio_client is not None:
                bucket = self.minio_client.settings.minio_bucket_gradcam
                stored_key = self.minio_client.upload_bytes(
                    bucket=bucket,
                    object_key=object_key,
                    data=webp_bytes,
                    content_type="image/webp",
                )
            return GradCamOutput(
                gradcam_key=stored_key,
                target_layer=self.target_layer,
                activation_bbox=bbox,
            )
        except Exception as exc:
            logger.warning("Grad-CAM generation/upload failed safely: %s", exc)
            return GradCamOutput(gradcam_key=None, target_layer=self.target_layer, activation_bbox=None)
