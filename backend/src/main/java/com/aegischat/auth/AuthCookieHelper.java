package com.aegischat.auth;

import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/**
 * Helper gắn/xóa Refresh Token dạng {@code HttpOnly} Cookie (SameSite=Lax, scoped {@code /api/v1/auth}).
 * Khi {@code rememberMe=false}, bỏ qua {@code Max-Age} để trình duyệt tự tạo Session Cookie (đóng là mất).
 */
@Component
public class AuthCookieHelper {

    public static final String REFRESH_COOKIE_NAME = "aegis_refresh_token";
    private static final String COOKIE_PATH = "/api/v1/auth";
    private static final Duration REMEMBER_MAX_AGE = Duration.ofDays(30);

    private final boolean cookieSecure;

    public AuthCookieHelper(@Value("${aegis.auth.cookie-secure:false}") boolean cookieSecure) {
        this.cookieSecure = cookieSecure;
    }

    public void writeRefreshCookie(HttpServletResponse response, String refreshToken, boolean rememberMe) {
        ResponseCookie.ResponseCookieBuilder builder = ResponseCookie.from(REFRESH_COOKIE_NAME, refreshToken)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite("Lax")
                .path(COOKIE_PATH);
        if (rememberMe) {
            builder.maxAge(REMEMBER_MAX_AGE);
        }
        response.addHeader(HttpHeaders.SET_COOKIE, builder.build().toString());
    }

    public void clearRefreshCookie(HttpServletResponse response) {
        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE_NAME, "")
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite("Lax")
                .path(COOKIE_PATH)
                .maxAge(Duration.ZERO)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}
