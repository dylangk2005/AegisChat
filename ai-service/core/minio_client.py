"""Client kết nối MinIO S3 giúp AI Worker tải ảnh/video gốc và tải lên bản đồ nhiệt Grad-CAM / khung hình bằng chứng."""

from __future__ import annotations

import io
from urllib.parse import urlparse

from minio import Minio
from minio.error import S3Error

from core.config import Settings, get_settings


class MinioStorageClient:
    """Thin wrapper over ``minio.Minio`` for streaming raw media and storing XAI artifacts."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        parsed = urlparse(self.settings.minio_endpoint)
        endpoint = parsed.netloc or self.settings.minio_endpoint
        secure = parsed.scheme == "https"
        self.client = Minio(
            endpoint=endpoint,
            access_key=self.settings.minio_root_user,
            secret_key=self.settings.minio_root_password,
            secure=secure,
        )

    def normalize_bucket_and_key(self, default_bucket: str, object_key: str) -> tuple[str, str]:
        """Support keys stored either with or without ``<bucket>/`` prefix."""
        cleaned = object_key.lstrip("/")
        if cleaned.startswith(f"{default_bucket}/"):
            return default_bucket, cleaned[len(default_bucket) + 1 :]
        return default_bucket, cleaned

    def download_bytes(self, object_key: str, default_bucket: str | None = None) -> bytes:
        """Download full object bytes from MinIO."""
        bucket = default_bucket or self.settings.minio_bucket_raw_media
        target_bucket, key = self.normalize_bucket_and_key(bucket, object_key)
        response = self.client.get_object(target_bucket, key)
        try:
            return response.read()
        finally:
            response.close()
            response.release_conn()

    def upload_bytes(
        self,
        bucket: str,
        object_key: str,
        data: bytes,
        content_type: str = "application/octet-stream",
    ) -> str:
        """Upload raw bytes to MinIO and return ``<bucket>/<object_key>``."""
        _, key = self.normalize_bucket_and_key(bucket, object_key)
        self.client.put_object(
            bucket_name=bucket,
            object_name=key,
            data=io.BytesIO(data),
            length=len(data),
            content_type=content_type,
        )
        return f"{bucket}/{key}"

    def ping(self) -> bool:
        """Check MinIO connectivity."""
        try:
            self.client.list_buckets()
            return True
        except (S3Error, OSError, Exception):
            return False
