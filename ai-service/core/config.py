"""Cấu hình tập trung đọc từ ``aegischat/.env`` (cổng RabbitMQ/Redis/MinIO, đường dẫn model và thư mục tạm video)."""

from __future__ import annotations

import os
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

_AI_SERVICE_DIR = Path(__file__).resolve().parent.parent
_ROOT_ENV_FILE = _AI_SERVICE_DIR.parent / ".env"


class Settings(BaseSettings):
    """Typed configuration for FastAPI, RabbitMQ, Redis, MinIO, and AI plugins."""

    model_config = SettingsConfigDict(
        env_file=str(_ROOT_ENV_FILE) if _ROOT_ENV_FILE.exists() else None,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Service
    ai_service_port: int = 8090
    ai_internal_api_key: str = "aegischat-internal-ai-key-change-me"
    ai_inference_mode: Literal["mock", "onnx"] = "mock"
    ai_model_path: str = "./models/model_v1.0.onnx"
    ai_pth_model_path: str = "./models/model_v1.0.pth"
    ai_dataset_manifest_path: str = r"D:\aegis-train\manifest.csv"
    active_model_version: str = "v1.0.0"

    # Video limits & scratch storage
    video_max_duration_sec: int = 60
    video_temp_dir: str = str(Path(tempfile.gettempdir()) / "aegis_jobs")

    # Redis
    redis_host: str = "localhost"
    redis_port: int = 16379
    redis_password: str = "aegis_redis_pass_change_me"
    redis_cache_ttl_sec: int = 86400

    # MinIO
    minio_endpoint: str = "http://localhost:19000"
    minio_root_user: str = "aegis_minio_admin"
    minio_root_password: str = "aegis_minio_secret_change_me"
    minio_bucket_raw_media: str = "raw-media"
    minio_bucket_gradcam: str = "gradcam-heatmaps"
    minio_bucket_video_evidence: str = "video-evidence-frames"
    minio_bucket_active_learning: str = "active-learning"

    # RabbitMQ
    rabbitmq_host: str = "localhost"
    rabbitmq_port: int = 25672
    rabbitmq_vhost: str = "/"
    rabbitmq_user: str = "aegis_rmq"
    rabbitmq_password: str = "aegis_rmq_pass_change_me"

    rabbitmq_mod_exchange: str = "aegis.mod.exchange"
    rabbitmq_image_queue: str = "moderation.image.queue"
    rabbitmq_video_queue: str = "moderation.video.queue"
    rabbitmq_result_queue: str = "moderation.result.queue"
    rabbitmq_result_routing_key: str = "mod.result"

    @property
    def resolved_onnx_path(self) -> Path:
        p = Path(self.ai_model_path)
        return p if p.is_absolute() else (_AI_SERVICE_DIR / p).resolve()

    @property
    def resolved_pth_path(self) -> Path:
        p = Path(self.ai_pth_model_path)
        return p if p.is_absolute() else (_AI_SERVICE_DIR / p).resolve()

    @property
    def resolved_manifest_path(self) -> Path:
        p = Path(self.ai_dataset_manifest_path)
        return p if p.is_absolute() else (_AI_SERVICE_DIR / p).resolve()

    @property
    def resolved_video_temp_dir(self) -> Path:
        # On Windows, map POSIX-style '/tmp/...' to system temp dir cleanly.
        raw = self.video_temp_dir
        if os.name == "nt" and raw.startswith("/tmp/"):
            rel = raw.removeprefix("/tmp/")
            return Path(tempfile.gettempdir()) / rel
        return Path(raw)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
