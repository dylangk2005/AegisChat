package com.aegischat.common.exception;

import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.web.bind.annotation.ControllerAdvice;

/**
 * Tầng 4: Bắt ngoại lệ phát sinh trong các hàm {@code @MessageMapping} của STOMP WebSocket
 * và gửi {@link ApiErrorResponse} về kênh cá nhân {@code /user/queue/errors}.
 */
@Slf4j
@ControllerAdvice
public class StompExceptionHandler {

    @MessageExceptionHandler(ApiException.class)
    @SendToUser("/queue/errors")
    public ApiErrorResponse handleApiException(ApiException ex) {
        return ApiErrorResponse.of(
                ex.getErrorCode(),
                ex.getMessage(),
                "/ws",
                ApiErrorResponse.newTraceId(),
                ex.getDetails()
        );
    }

    @MessageExceptionHandler(Exception.class)
    @SendToUser("/queue/errors")
    public ApiErrorResponse handleGeneric(Exception ex) {
        String traceId = ApiErrorResponse.newTraceId();
        log.error("[{}] Unhandled STOMP WebSocket exception", traceId, ex);
        return ApiErrorResponse.of(
                ErrorCode.SYSTEM_INTERNAL_ERROR,
                ErrorCode.SYSTEM_INTERNAL_ERROR.getDefaultMessage() + " (Mã tra cứu: " + traceId + ")",
                "/ws",
                traceId,
                null
        );
    }
}
