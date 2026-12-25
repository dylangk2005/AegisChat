package com.aegischat.common.exception;

import org.springframework.http.HttpStatus;

/**
 * Domain exception carrying HTTP status for consistent API error responses.
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;

    public ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public HttpStatus getStatus() {
        return status;
    }
}
