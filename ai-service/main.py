"""Cổng FastAPI cho AegisChat AI Microservice (cổng 8090).

Nhiệm vụ chính:
    - [TEMP-CLEANUP] Dọn rác thư mục tạm video lúc khởi động và quản lý vòng đời consumer RabbitMQ.
    - ``GET /health`` báo cáo chế độ suy luận (mock/onnx), phiên bản model và kết nối RabbitMQ/Redis/MinIO.
    - ``POST /internal/v1/retrain`` và ``POST /internal/v1/reload`` bảo vệ bằng ``X-Internal-Api-Key``.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, status

from core.config import Settings, get_settings
from core.minio_client import MinioStorageClient
from core.rabbitmq_client import ModerationRabbitMQWorker
from core.redis_sha256_cache import RedisSha256Cache
from retrain.head_retrainer import HeadRetrainer, InsufficientSamplesError, RetrainConflictError
from retrain.model_registry_loader import ModelRegistryLoader
from schemas import HealthResponse, ReloadRequest, ReloadResponse, RetrainRequest, RetrainResponse
from video.ffmpeg_extractor import JobScratchManager
from video.video_plugin import VideoModerationPlugin
from vision.image_plugin import ImageModerationPlugin
from vision.onnx_classifier import get_vision_classifier
from xai.gradcam_engine import GradCamEngine

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger(__name__)


class AIServiceContainer:
    """Holds singleton AI runtime components wired together on startup."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.minio_client = MinioStorageClient(settings)
        self.redis_cache = RedisSha256Cache(settings)
        self.classifier = get_vision_classifier(settings)
        self.gradcam_engine = GradCamEngine(minio_client=self.minio_client)
        self.registry_loader = ModelRegistryLoader(settings=settings, minio_client=self.minio_client)
        self.registry_loader.attach_runtime(
            onnx_classifier=self.classifier if settings.ai_inference_mode == "onnx" else None,
            gradcam_engine=self.gradcam_engine,
        )
        self.retrainer = HeadRetrainer(registry_loader=self.registry_loader, settings=settings)
        self.image_plugin = ImageModerationPlugin(
            classifier=self.classifier,
            redis_cache=self.redis_cache,
            gradcam_engine=self.gradcam_engine,
            registry_loader=self.registry_loader,
        )
        self.video_plugin = VideoModerationPlugin(
            classifier=self.classifier,
            redis_cache=self.redis_cache,
            gradcam_engine=self.gradcam_engine,
            registry_loader=self.registry_loader,
            minio_client=self.minio_client,
            settings=settings,
        )
        self.worker = ModerationRabbitMQWorker(
            plugins=[self.image_plugin, self.video_plugin],
            minio_client=self.minio_client,
            settings=settings,
        )
        self.scratch_manager = JobScratchManager(settings.resolved_video_temp_dir)


_container: AIServiceContainer | None = None


def get_container() -> AIServiceContainer:
    assert _container is not None, "AIServiceContainer not initialized"
    return _container


def verify_internal_api_key(
    x_internal_api_key: str | None = Header(default=None, alias="X-Internal-Api-Key"),
    settings: Settings = Depends(get_settings),
) -> None:
    """[SECURITY] Chặn các lệnh retrain/reload nội bộ nếu thiếu hoặc sai X-Internal-Api-Key."""
    if x_internal_api_key != settings.ai_internal_api_key:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or missing X-Internal-Api-Key",
        )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _container
    settings = get_settings()
    _container = AIServiceContainer(settings)
    purged = _container.scratch_manager.cleanup_all_jobs()
    if purged:
        logger.info("Startup sweep purged %d stale job directories.", purged)

    try:
        await _container.worker.start()
    except Exception as exc:
        logger.warning("RabbitMQ unavailable on startup (%s); /health will report disconnected.", exc)

    try:
        yield
    finally:
        await _container.worker.stop()


app = FastAPI(title="AegisChat AI Service", version="2.1.0", lifespan=lifespan)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Return runtime inference mode, active model version, and broker/store connectivity."""
    c = get_container()
    rmq_ok = c.worker.is_connected
    redis_ok = c.redis_cache.ping()
    minio_ok = c.minio_client.ping()
    overall = "ok" if (rmq_ok and redis_ok and minio_ok) else "degraded"
    return HealthResponse(
        status=overall,
        mode=c.settings.ai_inference_mode,
        modelVersion=c.registry_loader.active_version,
        pthVersion=c.registry_loader.active_version,
        rabbitmq="connected" if rmq_ok else "disconnected",
        redis="connected" if redis_ok else "disconnected",
        minio="connected" if minio_ok else "disconnected",
    )


@app.post("/internal/v1/retrain", response_model=RetrainResponse, dependencies=[Depends(verify_internal_api_key)])
def internal_retrain(request: RetrainRequest) -> RetrainResponse:
    """Trigger Backbone-Frozen Live Head-Retrain and Evaluation Gate."""
    c = get_container()
    try:
        return c.retrainer.run_retrain(request)
    except RetrainConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except InsufficientSamplesError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@app.post("/internal/v1/reload", response_model=ReloadResponse, dependencies=[Depends(verify_internal_api_key)])
def internal_reload(request: ReloadRequest) -> ReloadResponse:
    """Hot-reload or rollback synchronized ONNX + PyTorch model versions."""
    c = get_container()
    return c.registry_loader.reload_models(
        version_tag=request.versionTag,
        onnx_object_key=request.onnxObjectKey,
        pth_object_key=request.pthObjectKey,
    )
