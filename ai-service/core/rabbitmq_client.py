"""Worker RabbitMQ bất đồng bộ dùng ``aio-pika`` nhận job ảnh/video và đẩy kết quả về ``moderation.result.queue``.

Vì sao dùng ``prefetch_count=1`` và ``asyncio.to_thread``:
    Tách khung hình FFmpeg và suy luận ONNX/PyTorch ngốn CPU. Chạy trong ``to_thread`` giúp event loop
    của ``aio-pika`` luôn rảnh để gửi AMQP heartbeat không bị timeout giữa chừng khi xử lý video dài,
    còn ``prefetch=1`` tránh 1 worker ôm hết hàng chờ.
"""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Sequence

import aio_pika
from aio_pika.abc import AbstractIncomingMessage

from core.base_plugin import BaseModerationPlugin, InvalidMediaException, ModerationContext
from core.config import Settings, get_settings
from core.minio_client import MinioStorageClient
from schemas import ModerationJob, ModerationResult

logger = logging.getLogger(__name__)


class ModerationRabbitMQWorker:
    """Connects RabbitMQ ``moderation.image.queue`` & ``moderation.video.queue`` to plugins."""

    def __init__(
        self,
        plugins: Sequence[BaseModerationPlugin],
        minio_client: MinioStorageClient,
        settings: Settings | None = None,
    ) -> None:
        self.plugins = list(plugins)
        self.minio_client = minio_client
        self.settings = settings or get_settings()
        self._connection: aio_pika.abc.AbstractRobustConnection | None = None
        self._channel: aio_pika.abc.AbstractChannel | None = None
        self._mod_exchange: aio_pika.abc.AbstractExchange | None = None
        self._connected: bool = False

    @property
    def is_connected(self) -> bool:
        return self._connected and self._connection is not None and not self._connection.is_closed

    def _resolve_plugin(self, media_type: str) -> BaseModerationPlugin:
        for plugin in self.plugins:
            if plugin.can_handle(media_type):
                return plugin
        raise InvalidMediaException(f"No moderation plugin registered for mediaType={media_type}")

    async def start(self) -> None:
        """Connect to RabbitMQ, declare/fetch exchange & queues, and start consuming."""
        amqp_url = (
            f"amqp://{self.settings.rabbitmq_user}:{self.settings.rabbitmq_password}"
            f"@{self.settings.rabbitmq_host}:{self.settings.rabbitmq_port}/{self.settings.rabbitmq_vhost.lstrip('/')}"
        )
        self._connection = await aio_pika.connect_robust(amqp_url, timeout=10)
        self._channel = await self._connection.channel()
        await self._channel.set_qos(prefetch_count=1)

        self._mod_exchange = await self._channel.get_exchange(self.settings.rabbitmq_mod_exchange)
        image_queue = await self._channel.get_queue(self.settings.rabbitmq_image_queue)
        video_queue = await self._channel.get_queue(self.settings.rabbitmq_video_queue)

        await image_queue.consume(self._on_message)
        await video_queue.consume(self._on_message)
        self._connected = True
        logger.info("RabbitMQ worker connected and consuming image/video queues.")

    async def stop(self) -> None:
        """Close RabbitMQ channel and connection cleanly."""
        self._connected = False
        if self._connection and not self._connection.is_closed:
            await self._connection.close()

    def _process_job_sync(self, job: ModerationJob) -> ModerationResult:
        plugin = self._resolve_plugin(job.mediaType)
        media_bytes = self.minio_client.download_bytes(job.rawObjectKey)
        context = ModerationContext(
            message_id=job.messageId,
            room_id=job.roomId,
            sender_id=job.senderId,
            raw_object_key=job.rawObjectKey,
            sender_trust_score=job.senderTrustScore,
            active_model_version=job.activeModelVersion,
            global_config=job.globalConfig,
        )
        return plugin.analyze(media_bytes, context)

    async def _on_message(self, message: AbstractIncomingMessage) -> None:
        try:
            payload = json.loads(message.body.decode("utf-8"))
            job = ModerationJob.model_validate(payload)
            result = await asyncio.to_thread(self._process_job_sync, job)
            if self._mod_exchange is None:
                raise RuntimeError("RabbitMQ exchange not initialized")
            await self._mod_exchange.publish(
                aio_pika.Message(
                    body=result.model_dump_json().encode("utf-8"),
                    content_type="application/json",
                    delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                ),
                routing_key=self.settings.rabbitmq_result_routing_key,
            )
            await message.ack()
        except InvalidMediaException as exc:
            logger.warning("Invalid media job sent to DLQ: %s", exc)
            await message.nack(requeue=False)
        except Exception as exc:
            logger.exception("Unexpected error processing moderation job: %s", exc)
            await message.nack(requeue=False)
