"""Bộ đệm Redis theo khóa SHA-256 bất biến cho kết quả AI.

[SECURITY] Vì sao CHỈ dùng SHA-256 (tuyệt đối không dùng pHash/dHash):
    Hash cảm nhận (pHash) dễ bị tấn công bằng cách ghép thêm chi tiết vũ khí nhỏ vào góc ảnh sạch
    để ép trùng khóa và lọt kiểm duyệt SAFE. SHA-256 đổi hoàn toàn chỉ với 1 bit thay đổi.

[PIPELINE] Vì sao chỉ lưu vector xác suất thô:
    Không cache theo ``action`` phụ thuộc ``trust_score`` người gửi; mỗi request đọc cache xong vẫn
    tính lại ngưỡng động (< 1ms) theo đúng uy tín người gửi tại thời điểm hiện tại.
"""

from __future__ import annotations

import hashlib
import json
from typing import Any

import redis

from core.config import Settings, get_settings


def sha256_hex(data: bytes) -> str:
    """Compute SHA-256 hex digest of raw media bytes."""
    return hashlib.sha256(data).hexdigest()


class RedisSha256Cache:
    """Redis cache keyed by ``aegis:media:sha256:{sha256}:{model_version}``."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self.client = redis.Redis(
            host=self.settings.redis_host,
            port=self.settings.redis_port,
            password=self.settings.redis_password or None,
            decode_responses=True,
            socket_connect_timeout=2.0,
            socket_timeout=2.0,
        )

    @staticmethod
    def build_key(sha256: str, model_version: str) -> str:
        return f"aegis:media:sha256:{sha256}:{model_version}"

    def get_raw_entry(self, sha256: str, model_version: str) -> dict[str, Any] | None:
        """Fetch cached raw inference JSON if present; return None on miss or Redis error."""
        try:
            raw = self.client.get(self.build_key(sha256, model_version))
            if not raw:
                return None
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, dict) else None
        except Exception:
            return None

    def set_raw_entry(
        self,
        sha256: str,
        model_version: str,
        payload: dict[str, Any],
        ttl_sec: int | None = None,
    ) -> None:
        """Store raw model probabilities/telemetry in Redis with TTL."""
        try:
            self.client.setex(
                name=self.build_key(sha256, model_version),
                time=ttl_sec or self.settings.redis_cache_ttl_sec,
                value=json.dumps(payload, ensure_ascii=False),
            )
        except Exception:
            # Cache failures must never break moderation flow.
            return

    def ping(self) -> bool:
        """Check Redis connectivity."""
        try:
            return bool(self.client.ping())
        except Exception:
            return False
