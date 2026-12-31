package com.aegischat.config;

import com.aegischat.common.exception.ApiErrorResponse;
import com.aegischat.common.exception.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/**
 * Tầng 1: Trả JSON {@link ApiErrorResponse} chuẩn ngay tại Spring Security Filter
 * khi thiếu/hết hạn JWT ({@code 401 AUTH_UNAUTHORIZED / AUTH_SESSION_REVOKED}) hoặc thiếu quyền ({@code 403 AUTH_FORBIDDEN}).
 */
@RequiredArgsConstructor
@Component
public class SecurityExceptionHandlers implements AuthenticationEntryPoint, AccessDeniedHandler {

    private final ObjectMapper objectMapper;

    @Override
    public void commence(
            HttpServletRequest request,
            HttpServletResponse response,
            AuthenticationException authException
    ) throws IOException {
        Object attr = request.getAttribute(JwtAuthFilter.AUTH_ERROR_CODE_ATTR);
        ErrorCode code = (attr instanceof ErrorCode ec) ? ec : ErrorCode.AUTH_UNAUTHORIZED;
        writeError(request, response, code);
    }

    @Override
    public void handle(
            HttpServletRequest request,
            HttpServletResponse response,
            AccessDeniedException accessDeniedException
    ) throws IOException {
        writeError(request, response, ErrorCode.AUTH_FORBIDDEN);
    }

    private void writeError(HttpServletRequest request, HttpServletResponse response, ErrorCode errorCode)
            throws IOException {
        ApiErrorResponse payload = ApiErrorResponse.of(
                errorCode,
                errorCode.getDefaultMessage(),
                request.getRequestURI(),
                ApiErrorResponse.newTraceId(),
                null
        );
        response.setStatus(errorCode.getStatus().value());
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write(objectMapper.writeValueAsString(payload));
    }
}
