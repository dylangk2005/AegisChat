package com.aegischat.common.dto;

import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.ModerationStatus;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Client-safe message DTO produced after receiver-scoped URL redaction (MINOR/BLOCKED).
 */
public record ChatMessageViewDto(
        String id,
        String roomId,
        String senderId,
        MessageType messageType,
        ModerationStatus moderationStatus,
        String textContent,
        List<String> extractedLinks,
        String mediaUrl,
        String gradcamUrl,
        String friendlyReason,
        Map<String, Object> mediaPayload,
        Map<String, Object> aiMetadata,
        Instant createdAt
) {}
