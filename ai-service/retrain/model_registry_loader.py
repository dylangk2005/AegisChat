"""Trình tải nóng phiên bản mô hình AI an toàn luồng (atomic lock), giữ đồng bộ giữa ONNX Runtime và checkpoint PyTorch."""

from __future__ import annotations

import logging
import threading
from pathlib import Path

from core.config import Settings, get_settings
from core.minio_client import MinioStorageClient
from schemas import ReloadResponse

logger = logging.getLogger(__name__)


class ModelRegistryLoader:
    """Atomically swaps active ``.onnx`` and ``.pth`` versions under a thread lock."""

    def __init__(
        self,
        settings: Settings | None = None,
        minio_client: MinioStorageClient | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.minio_client = minio_client
        self._lock = threading.Lock()
        self.active_version: str = self.settings.active_model_version
        self.active_onnx_key: str = str(self.settings.resolved_onnx_path)
        self.active_pth_key: str | None = str(self.settings.resolved_pth_path)
        self._onnx_classifier: object | None = None
        self._gradcam_engine: object | None = None

    def attach_runtime(self, onnx_classifier: object | None, gradcam_engine: object | None) -> None:
        """Attach runtime classifier and Grad-CAM engine for live hot-reload."""
        self._onnx_classifier = onnx_classifier
        self._gradcam_engine = gradcam_engine

    def load_initial_pth(self) -> bool:
        """Load the configured ``.pth`` checkpoint into Grad-CAM on startup when in ``onnx`` mode."""
        pth_path = self.settings.resolved_pth_path
        if self.settings.ai_inference_mode == "onnx" and self._gradcam_engine is not None and pth_path.exists():
            return self._try_load_pth_into_gradcam(pth_path)
        logger.info(
            "Startup PyTorch Grad-CAM checkpoint not loaded (mode=%s, pth_exists=%s)",
            self.settings.ai_inference_mode,
            pth_path.exists(),
        )
        return False

    def reload_models(
        self,
        version_tag: str,
        onnx_object_key: str,
        pth_object_key: str | None = None,
    ) -> ReloadResponse:
        """Reload both ONNX session and PyTorch Grad-CAM checkpoint atomically."""
        with self._lock:
            models_dir = self.settings.resolved_onnx_path.parent
            models_dir.mkdir(parents=True, exist_ok=True)

            local_onnx = self._resolve_or_download(onnx_object_key, models_dir / f"model_{version_tag}.onnx")
            local_pth: Path | None = None
            if pth_object_key:
                local_pth = self._resolve_or_download(pth_object_key, models_dir / f"model_{version_tag}.pth")

            if self.settings.ai_inference_mode == "onnx" and self._onnx_classifier is not None and local_onnx.exists():
                reload_fn = getattr(self._onnx_classifier, "reload_session", None)
                if callable(reload_fn):
                    reload_fn(local_onnx)

            if self._gradcam_engine is not None and local_pth is not None and local_pth.exists():
                self._try_load_pth_into_gradcam(local_pth)

            self.active_version = version_tag
            self.active_onnx_key = onnx_object_key
            self.active_pth_key = pth_object_key
            logger.info("Synchronized model reload -> version=%s onnx=%s pth=%s", version_tag, onnx_object_key, pth_object_key)
            return ReloadResponse(
                status="RELOADED",
                versionTag=version_tag,
                onnxObjectKey=onnx_object_key,
                pthObjectKey=pth_object_key,
                mode=self.settings.ai_inference_mode,
            )

    def _resolve_or_download(self, object_key: str, dest_path: Path) -> Path:
        candidate = Path(object_key)
        if candidate.exists() and candidate.stat().st_size > 0:
            return candidate
        # Match existing local artifact by basename (e.g. active-learning/models/model_v1.0.onnx -> models/model_v1.0.onnx)
        local_by_name = dest_path.parent / Path(object_key).name
        if local_by_name.exists() and local_by_name.stat().st_size > 0:
            return local_by_name
        if self.minio_client is not None:
            try:
                data = self.minio_client.download_bytes(
                    object_key,
                    default_bucket=self.settings.minio_bucket_active_learning,
                )
                dest_path.write_bytes(data)
                return dest_path
            except Exception as exc:
                logger.warning("Could not download %s from MinIO (keeping local reference): %s", object_key, exc)
        if dest_path.exists() and dest_path.stat().st_size > 0:
            return dest_path
        return dest_path

    def _try_load_pth_into_gradcam(self, pth_path: Path) -> bool:
        try:
            import torch

            checkpoint = torch.load(pth_path, map_location="cpu", weights_only=False)
            set_fn = getattr(self._gradcam_engine, "set_torch_model", None)
            if callable(set_fn) and hasattr(checkpoint, "eval"):
                checkpoint.eval()
                set_fn(checkpoint)
                logger.info("Loaded PyTorch Grad-CAM checkpoint: %s", pth_path)
                return True
            logger.warning("PyTorch checkpoint lacks eval() or Grad-CAM hook unavailable: %s", pth_path)
            return False
        except Exception as exc:
            logger.warning("Skipping PyTorch checkpoint reload (%s): %s", pth_path, exc)
            return False
