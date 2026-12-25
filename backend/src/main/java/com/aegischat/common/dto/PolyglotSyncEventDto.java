package com.aegischat.common.dto;

import java.util.Map;

/**
 * Idempotent event published to ``db.sync.queue`` after PostgreSQL transaction commits.
 */
public record PolyglotSyncEventDto(
        String eventId,
        String mongoMessageId,
        String roomId,
        String newStatus,
        Map<String, Object> humanReview,
        int syncVersion
) {}
