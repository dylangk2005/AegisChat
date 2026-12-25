package com.aegischat.common.dto;

import com.aegischat.common.enums.DeployStatus;
import com.aegischat.common.enums.TicketStatus;
import com.aegischat.common.enums.TicketType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/**
 * Bộ DTO cho cổng Admin và Super Admin (phiếu kiểm duyệt, model AI, ngưỡng toàn cục và nhật ký audit).
 */
public final class AdminDtos {

    private AdminDtos() {}

    public record ModerationTicketDto(
            UUID id,
            String mongoMessageId,
            UUID roomId,
            UUID senderId,
            UUID reporterId,
            TicketType ticketType,
            String mediaType,
            String aiOriginalLabel,
            TicketStatus status,
            UUID assignedAdminId,
            String humanGroundTruthLabel,
            String moderatorNote,
            Instant createdAt,
            Instant resolvedAt
    ) {}

    public record ModelVersionDto(
            UUID id,
            String versionTag,
            String onnxObjectKey,
            String pthObjectKey,
            int coreSampleCount,
            int newSampleCount,
            BigDecimal macroF1Score,
            BigDecimal falsePositiveRate,
            BigDecimal avgLatencyMs,
            Map<String, Object> confusionMatrix,
            boolean isActive,
            DeployStatus deployStatus,
            Instant createdAt
    ) {}

    public record AiGlobalConfigDto(
            UUID id,
            BigDecimal baseThetaBlur,
            BigDecimal baseThetaBlock,
            BigDecimal uncertaintyEntropyTau,
            BigDecimal uncertaintyMarginTau,
            Map<String, Object> classSeverityWeights,
            Instant updatedAt
    ) {}

    public record AuditLogDto(
            UUID id,
            UUID actorId,
            String actorRole,
            String actionType,
            String targetResource,
            Map<String, Object> detailsPayload,
            Instant createdAt
    ) {}
}
