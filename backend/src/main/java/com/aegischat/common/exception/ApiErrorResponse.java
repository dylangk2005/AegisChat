package com.aegischat.common.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/**
 * Cấu trúc JSON phản hồi lỗi thống nhất toàn hệ thống (REST, Security Filter và WebSocket STOMP).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiErrorResponse(
        String timestamp,
        int status,
        String error,
        String code,
        int numericCode,
        String message,
        String path,
        String traceId,
        Map<String, Object> details
) {

    public static String newTraceId() {
        return "err-" + UUID.randomUUID().toString().substring(0, 8);
    }

    public static ApiErrorResponse of(
            ErrorCode errorCode,
            String customMessage,
            String path,
            String traceId,
            Map<String, Object> details
    ) {
        String finalMessage = (customMessage == null || customMessage.isBlank())
                ? errorCode.getDefaultMessage()
                : customMessage;
        Map<String, Object> finalDetails = (details == null || details.isEmpty()) ? null : details;
        return new ApiErrorResponse(
                Instant.now().toString(),
                errorCode.getStatus().value(),
                errorCode.getStatus().getReasonPhrase(),
                errorCode.name(),
                errorCode.getNumericCode(),
                finalMessage,
                path,
                traceId != null ? traceId : newTraceId(),
                finalDetails
        );
    }
}
