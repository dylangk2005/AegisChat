package com.aegischat.common.document;

import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.ModerationStatus;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

/**
 * Tài liệu MongoDB ánh xạ collection {@code chat_messages} (L1-02), lưu nội dung tin nhắn, payload media và kết quả XAI.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Document(collection = "chat_messages")
public class ChatMessageDocument {

    @Id
    private String id;

    @Field("room_id")
    private String roomId;

    @Field("sender_id")
    private String senderId;

    @Field("message_type")
    private MessageType messageType;

    @Builder.Default
    @Field("moderation_status")
    private ModerationStatus moderationStatus = ModerationStatus.PENDING;

    @Field("text_content")
    private String textContent;

    @Builder.Default
    @Field("extracted_links")
    private List<String> extractedLinks = List.of();

    @Field("media_payload")
    private Map<String, Object> mediaPayload;

    @Field("ai_metadata")
    private Map<String, Object> aiMetadata;

    @Builder.Default
    @Field("sync_version")
    private int syncVersion = 1;

    @Builder.Default
    @Field("created_at")
    private Instant createdAt = Instant.now();

    @Builder.Default
    @Field("updated_at")
    private Instant updatedAt = Instant.now();
}
