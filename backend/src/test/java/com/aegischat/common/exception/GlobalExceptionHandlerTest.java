package com.aegischat.common.exception;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

class GlobalExceptionHandlerTest {

    private GlobalExceptionHandler handler;
    private MockHttpServletRequest request;

    @BeforeEach
    void setUp() {
        handler = new GlobalExceptionHandler();
        request = new MockHttpServletRequest("POST", "/api/v1/test");
    }

    @Test
    void handlesApiExceptionWithErrorCodeAndDetails() {
        ApiException ex = new ApiException(
                ErrorCode.AUTH_EMAIL_NOT_VERIFIED,
                "Email chưa được xác thực.",
                Map.of("email", "user@example.com")
        );
        ResponseEntity<ApiErrorResponse> resp = handler.handleApiException(ex, request);
        assertEquals(HttpStatus.FORBIDDEN, resp.getStatusCode());
        ApiErrorResponse body = resp.getBody();
        assertNotNull(body);
        assertEquals("AUTH_EMAIL_NOT_VERIFIED", body.code());
        assertEquals(2006, body.numericCode());
        assertEquals("/api/v1/test", body.path());
        assertTrue(body.traceId().startsWith("err-"));
        assertEquals("user@example.com", body.details().get("email"));
    }

    @Test
    void handlesMethodNotAllowed405() {
        var ex = new HttpRequestMethodNotSupportedException("GET", List.of("POST"));
        ResponseEntity<ApiErrorResponse> resp = handler.handleMethodNotAllowed(ex, request);
        assertEquals(HttpStatus.METHOD_NOT_ALLOWED, resp.getStatusCode());
        assertEquals("REQ_METHOD_NOT_ALLOWED", resp.getBody().code());
        assertEquals(1006, resp.getBody().numericCode());
        assertEquals(List.of(HttpMethod.POST.name()), resp.getBody().details().get("supportedMethods"));
    }

    @Test
    void handlesUnsupportedMediaType415() {
        var ex = new HttpMediaTypeNotSupportedException(MediaType.TEXT_PLAIN, List.of(MediaType.APPLICATION_JSON));
        ResponseEntity<ApiErrorResponse> resp = handler.handleMediaTypeNotSupported(ex, request);
        assertEquals(HttpStatus.UNSUPPORTED_MEDIA_TYPE, resp.getStatusCode());
        assertEquals("REQ_MEDIA_TYPE_NOT_SUPPORTED", resp.getBody().code());
        assertEquals(1007, resp.getBody().numericCode());
    }

    @Test
    void handlesTypeMismatch400() throws Exception {
        MethodParameter param = new MethodParameter(
                GlobalExceptionHandlerTest.class.getDeclaredMethod("dummyUuid", UUID.class), 0
        );
        var ex = new MethodArgumentTypeMismatchException("not-a-uuid", UUID.class, "roomId", param, null);
        ResponseEntity<ApiErrorResponse> resp = handler.handleTypeMismatch(ex, request);
        assertEquals(HttpStatus.BAD_REQUEST, resp.getStatusCode());
        assertEquals("REQ_INVALID_PARAM_TYPE", resp.getBody().code());
        assertEquals(1003, resp.getBody().numericCode());
        assertEquals("roomId", resp.getBody().details().get("parameter"));
        assertEquals("UUID", resp.getBody().details().get("expectedType"));
    }

    @Test
    void handlesMalformedJson400() {
        var ex = new HttpMessageNotReadableException("broken json", (HttpInputMessage) null);
        ResponseEntity<ApiErrorResponse> resp = handler.handleNotReadable(ex, request);
        assertEquals(HttpStatus.BAD_REQUEST, resp.getStatusCode());
        assertEquals("REQ_MALFORMED_BODY", resp.getBody().code());
        assertEquals(1004, resp.getBody().numericCode());
    }

    @Test
    void handlesDataIntegrityViolation409WithoutLeakingSql() {
        var ex = new DataIntegrityViolationException("duplicate key violates unique constraint users_email_key");
        ResponseEntity<ApiErrorResponse> resp = handler.handleDataIntegrity(ex, request);
        assertEquals(HttpStatus.CONFLICT, resp.getStatusCode());
        assertEquals("DATA_CONFLICT", resp.getBody().code());
        assertEquals(9001, resp.getBody().numericCode());
        assertFalse(resp.getBody().message().contains("users_email_key"));
    }

    @Test
    void handlesGenericException500WithoutLeakingDetails() {
        var ex = new RuntimeException("SECRET_DB_PASSWORD_LEAK");
        ResponseEntity<ApiErrorResponse> resp = handler.handleGeneric(ex, request);
        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, resp.getStatusCode());
        assertEquals("SYSTEM_INTERNAL_ERROR", resp.getBody().code());
        assertEquals(9099, resp.getBody().numericCode());
        assertFalse(resp.getBody().message().contains("SECRET_DB_PASSWORD_LEAK"));
        assertTrue(resp.getBody().message().contains(resp.getBody().traceId()));
    }

    @SuppressWarnings("unused")
    private void dummyUuid(UUID roomId) {}
}
