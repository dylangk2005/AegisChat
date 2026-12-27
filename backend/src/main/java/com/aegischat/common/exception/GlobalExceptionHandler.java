package com.aegischat.common.exception;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Tầng 2 &amp; 3: Bộ xử lý ngoại lệ REST tập trung (HTTP/Method Binding, Validation, RBAC, DB và fallback 500 ẩn chi tiết nội bộ).
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ApiErrorResponse> handleApiException(ApiException ex, HttpServletRequest request) {
        return respond(ex.getErrorCode(), ex.getMessage(), request, ex.getDetails());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> handleBodyValidation(
            MethodArgumentNotValidException ex,
            HttpServletRequest request
    ) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (FieldError err : ex.getBindingResult().getFieldErrors()) {
            fields.putIfAbsent(err.getField(), err.getDefaultMessage() != null ? err.getDefaultMessage() : "Không hợp lệ");
        }
        String summary = fields.isEmpty()
                ? ErrorCode.REQ_VALIDATION_FAILED.getDefaultMessage()
                : fields.entrySet().iterator().next().getKey() + ": " + fields.entrySet().iterator().next().getValue();
        return respond(ErrorCode.REQ_VALIDATION_FAILED, summary, request, fields.isEmpty() ? null : Map.of("fields", fields));
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    public ResponseEntity<ApiErrorResponse> handleMethodValidation(
            HandlerMethodValidationException ex,
            HttpServletRequest request
    ) {
        Map<String, String> fields = new LinkedHashMap<>();
        ex.getParameterValidationResults().forEach(result -> {
            String paramName = result.getMethodParameter().getParameterName();
            if (paramName == null || paramName.isBlank()) {
                paramName = "param" + result.getMethodParameter().getParameterIndex();
            }
            if (!result.getResolvableErrors().isEmpty()) {
                String msg = result.getResolvableErrors().getFirst().getDefaultMessage();
                fields.putIfAbsent(paramName, msg != null ? msg : "Không hợp lệ");
            }
        });
        return respond(
                ErrorCode.REQ_METHOD_VALIDATION_FAILED,
                ErrorCode.REQ_METHOD_VALIDATION_FAILED.getDefaultMessage(),
                request,
                fields.isEmpty() ? null : Map.of("fields", fields)
        );
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiErrorResponse> handleConstraintViolation(
            ConstraintViolationException ex,
            HttpServletRequest request
    ) {
        Map<String, String> fields = new LinkedHashMap<>();
        ex.getConstraintViolations().forEach(cv -> {
            String path = cv.getPropertyPath() != null ? cv.getPropertyPath().toString() : "param";
            int dot = path.lastIndexOf('.');
            String field = dot >= 0 ? path.substring(dot + 1) : path;
            fields.putIfAbsent(field, cv.getMessage());
        });
        return respond(
                ErrorCode.REQ_METHOD_VALIDATION_FAILED,
                ErrorCode.REQ_METHOD_VALIDATION_FAILED.getDefaultMessage(),
                request,
                fields.isEmpty() ? null : Map.of("fields", fields)
        );
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiErrorResponse> handleTypeMismatch(
            MethodArgumentTypeMismatchException ex,
            HttpServletRequest request
    ) {
        String expected = ex.getRequiredType() != null ? ex.getRequiredType().getSimpleName() : "hợp lệ";
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("parameter", ex.getName());
        details.put("expectedType", expected);
        return respond(
                ErrorCode.REQ_INVALID_PARAM_TYPE,
                "Tham số '" + ex.getName() + "' không đúng định dạng " + expected + ".",
                request,
                details
        );
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> handleNotReadable(
            HttpMessageNotReadableException ex,
            HttpServletRequest request
    ) {
        return respond(
                ErrorCode.REQ_MALFORMED_BODY,
                ErrorCode.REQ_MALFORMED_BODY.getDefaultMessage(),
                request,
                null
        );
    }

    @ExceptionHandler({
            MissingServletRequestParameterException.class,
            MissingServletRequestPartException.class,
            MissingRequestHeaderException.class
    })
    public ResponseEntity<ApiErrorResponse> handleMissingParam(Exception ex, HttpServletRequest request) {
        String param = switch (ex) {
            case MissingServletRequestParameterException p -> p.getParameterName();
            case MissingServletRequestPartException part -> part.getRequestPartName();
            case MissingRequestHeaderException hdr -> hdr.getHeaderName();
            default -> "unknown";
        };
        return respond(
                ErrorCode.REQ_MISSING_PARAM,
                "Thiếu tham số bắt buộc: " + param + ".",
                request,
                Map.of("parameter", param)
        );
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> handleMethodNotAllowed(
            HttpRequestMethodNotSupportedException ex,
            HttpServletRequest request
    ) {
        List<String> supported = ex.getSupportedHttpMethods() != null
                ? ex.getSupportedHttpMethods().stream().map(HttpMethod::name).toList()
                : List.of();
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("method", ex.getMethod());
        if (!supported.isEmpty()) {
            details.put("supportedMethods", supported);
        }
        return respond(
                ErrorCode.REQ_METHOD_NOT_ALLOWED,
                "Phương thức " + ex.getMethod() + " không được hỗ trợ cho đường dẫn này.",
                request,
                details
        );
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> handleMediaTypeNotSupported(
            HttpMediaTypeNotSupportedException ex,
            HttpServletRequest request
    ) {
        String contentType = ex.getContentType() != null ? ex.getContentType().toString() : "unknown";
        return respond(
                ErrorCode.REQ_MEDIA_TYPE_NOT_SUPPORTED,
                ErrorCode.REQ_MEDIA_TYPE_NOT_SUPPORTED.getDefaultMessage(),
                request,
                Map.of("contentType", contentType)
        );
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiErrorResponse> handleMaxSize(
            MaxUploadSizeExceededException ex,
            HttpServletRequest request
    ) {
        return respond(
                ErrorCode.REQ_PAYLOAD_TOO_LARGE,
                ErrorCode.REQ_PAYLOAD_TOO_LARGE.getDefaultMessage(),
                request,
                null
        );
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleNoResource(
            NoResourceFoundException ex,
            HttpServletRequest request
    ) {
        return respond(
                ErrorCode.REQ_ENDPOINT_NOT_FOUND,
                ErrorCode.REQ_ENDPOINT_NOT_FOUND.getDefaultMessage(),
                request,
                null
        );
    }

    @ExceptionHandler({AuthorizationDeniedException.class, AccessDeniedException.class})
    public ResponseEntity<ApiErrorResponse> handleAccessDenied(Exception ex, HttpServletRequest request) {
        return respond(
                ErrorCode.AUTH_FORBIDDEN,
                ErrorCode.AUTH_FORBIDDEN.getDefaultMessage(),
                request,
                null
        );
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiErrorResponse> handleDataIntegrity(
            DataIntegrityViolationException ex,
            HttpServletRequest request
    ) {
        String traceId = ApiErrorResponse.newTraceId();
        String path = request != null ? request.getRequestURI() : null;
        log.warn("[{}] Data integrity conflict at {}: {}", traceId, path, ex.getMostSpecificCause().getMessage());
        return ResponseEntity.status(ErrorCode.DATA_CONFLICT.getStatus()).body(
                ApiErrorResponse.of(
                        ErrorCode.DATA_CONFLICT,
                        ErrorCode.DATA_CONFLICT.getDefaultMessage(),
                        path,
                        traceId,
                        null
                )
        );
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> handleGeneric(Exception ex, HttpServletRequest request) {
        String traceId = ApiErrorResponse.newTraceId();
        String path = request != null ? request.getRequestURI() : null;
        log.error("[{}] Unhandled exception at {}", traceId, path, ex);
        // [SECURITY] Không lộ ex.getMessage() / SQL ra response; trả traceId để đối chiếu log server.
        return ResponseEntity.status(ErrorCode.SYSTEM_INTERNAL_ERROR.getStatus()).body(
                ApiErrorResponse.of(
                        ErrorCode.SYSTEM_INTERNAL_ERROR,
                        ErrorCode.SYSTEM_INTERNAL_ERROR.getDefaultMessage() + " (Mã tra cứu: " + traceId + ")",
                        path,
                        traceId,
                        null
                )
        );
    }

    private ResponseEntity<ApiErrorResponse> respond(
            ErrorCode errorCode,
            String message,
            HttpServletRequest request,
            Map<String, Object> details
    ) {
        String path = request != null ? request.getRequestURI() : null;
        String traceId = ApiErrorResponse.newTraceId();
        return ResponseEntity.status(errorCode.getStatus()).body(
                ApiErrorResponse.of(errorCode, message, path, traceId, details)
        );
    }
}
