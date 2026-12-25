"""Khung Plugin trừu tượng tách luồng xử lý Ảnh / Video khỏi tầng FastAPI và RabbitMQ."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass

from schemas import GlobalConfigPayload, MediaType, ModerationResult


class InvalidMediaException(Exception):
    """Raised when uploaded media is corrupt, unreadable, or violates media limits.

    Why this exists:
        Workers catch this exception to negatively acknowledge (``nack`` without
        requeue) invalid jobs directly to ``moderation.dlq`` instead of crashing
        the worker loop.
    """


@dataclass(frozen=True)
class ModerationContext:
    """Execution context passed alongside raw media bytes to a plugin."""

    message_id: str
    room_id: str
    sender_id: str
    raw_object_key: str
    sender_trust_score: int
    active_model_version: str
    global_config: GlobalConfigPayload


class BaseModerationPlugin(ABC):
    """Plugin interface decoupling moderation media pipelines from FastAPI/RabbitMQ."""

    @abstractmethod
    def can_handle(self, media_type: MediaType | str) -> bool:
        """Return True if this plugin processes the given ``media_type``."""

    @abstractmethod
    def analyze(self, media_bytes: bytes, context: ModerationContext) -> ModerationResult:
        """Analyze raw media bytes and return a complete ``ModerationResult``."""
