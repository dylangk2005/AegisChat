package com.aegischat.common.exception;

import java.util.Map;
import org.springframework.http.HttpStatus;

/**
 * Domain exception mang {@link ErrorCode}, HTTP status và optional structured {@code details}.
 * Giữ tương thích ngược constructor {@code ApiException(HttpStatus, String)}.
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final ErrorCode errorCode;
    private final Map<String, Object> details;

    public ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
        this.errorCode = ErrorCode.fromHttpStatus(status);
        this.details = null;
    }

    public ApiException(ErrorCode errorCode) {
        this(errorCode, errorCode.getDefaultMessage(), null);
    }

    public ApiException(ErrorCode errorCode, String message) {
        this(errorCode, message, null);
    }

    public ApiException(ErrorCode errorCode, String message, Map<String, Object> details) {
        super((message == null || message.isBlank()) ? errorCode.getDefaultMessage() : message);
        this.status = errorCode.getStatus();
        this.errorCode = errorCode;
        this.details = (details == null || details.isEmpty()) ? null : details;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public ErrorCode getErrorCode() {
        return errorCode;
    }

    public Map<String, Object> getDetails() {
        return details;
    }
}
