package com.aegischat.sync;

import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.dto.PolyglotSyncEventDto;
import com.aegischat.common.enums.ModerationStatus;
import com.aegischat.config.RabbitMqConfig;
import com.aegischat.room.ChatMessageRepository;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/**
 * Consumer bất đồng bộ đồng bộ phán quyết của Admin từ PostgreSQL sang collection {@code chat_messages} (MongoDB).
 *
 * <p>Đảm bảo tính lũy đẳng (idempotent) bằng bộ đếm {@code syncVersion}.
 */
@Slf4j
@RequiredArgsConstructor
@Service
public class PolyglotSyncConsumer {

    private final ChatMessageRepository chatMessageRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectMapper objectMapper;

    /** Lắng nghe sự kiện từ {@code db.sync.queue}. */
    @RabbitListener(queues = RabbitMqConfig.DB_SYNC_QUEUE)
    public void onSyncMessage(Message message) {
        PolyglotSyncEventDto event = objectMapper.readValue(message.getBody(), PolyglotSyncEventDto.class);
        applySyncEvent(event);
    }

    /**
     * [IDEMPOTENT] Chỉ cập nhật MongoDB khi {@code event.syncVersion() > doc.getSyncVersion()} và phát STOMP thông báo.
     */
    public boolean applySyncEvent(PolyglotSyncEventDto event) {
        ChatMessageDocument doc = chatMessageRepository.findById(event.mongoMessageId()).orElse(null);
        if (doc == null) {
            return false;
        }
        // [IDEMPOTENT] Bỏ qua sự kiện cũ hoặc trùng lặp khi RabbitMQ gửi lại message
        if (doc.getSyncVersion() >= event.syncVersion()) {
            log.debug("Skipped stale sync event msgId={} docVer={} eventVer={}",
                    event.mongoMessageId(), doc.getSyncVersion(), event.syncVersion());
            return false;
        }

        doc.setModerationStatus(ModerationStatus.valueOf(event.newStatus()));
        Map<String, Object> aiMeta = doc.getAiMetadata() != null
                ? new HashMap<>(doc.getAiMetadata())
                : new HashMap<>();
        aiMeta.put("human_review", event.humanReview());
        doc.setAiMetadata(aiMeta);
        doc.setSyncVersion(event.syncVersion());
        doc.setUpdatedAt(Instant.now());
        chatMessageRepository.save(doc);

        messagingTemplate.convertAndSend(
                "/topic/room." + event.roomId(),
                (Object) Map.of(
                        "eventType", "MESSAGE_ADMIN_OVERRIDDEN",
                        "messageId", event.mongoMessageId(),
                        "newStatus", event.newStatus(),
                        "syncVersion", event.syncVersion()
                )
        );
        return true;
    }
}
