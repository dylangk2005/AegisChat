package com.aegischat.auth;

import com.aegischat.common.dto.AuthDtos.*;
import com.aegischat.common.exception.ApiException;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final AuthCookieHelper authCookieHelper;

    public AuthController(AuthService authService, AuthCookieHelper authCookieHelper) {
        this.authService = authService;
        this.authCookieHelper = authCookieHelper;
    }

    @PostMapping("/register")
    public ResponseEntity<RegisterResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/verify-email")
    public ResponseEntity<AuthResponse> verifyEmail(
            @Valid @RequestBody VerifyEmailRequest request,
            HttpServletResponse response
    ) {
        AuthResponse auth = authService.verifyEmail(request);
        authCookieHelper.writeRefreshCookie(response, auth.refreshToken(), false);
        return ResponseEntity.ok(stripRefreshToken(auth));
    }

    @PostMapping("/resend-verification")
    public ResponseEntity<RegisterResponse> resendVerification(@Valid @RequestBody ResendVerificationRequest request) {
        return ResponseEntity.ok(authService.resendVerification(request));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletResponse response
    ) {
        boolean rememberMe = Boolean.TRUE.equals(request.rememberMe());
        AuthResponse auth = authService.login(request);
        authCookieHelper.writeRefreshCookie(response, auth.refreshToken(), rememberMe);
        return ResponseEntity.ok(stripRefreshToken(auth));
    }

    @GetMapping("/google/config")
    public ResponseEntity<GoogleConfigResponse> googleConfig() {
        return ResponseEntity.ok(authService.getGoogleConfig());
    }

    @PostMapping("/google")
    public ResponseEntity<GoogleAuthResponse> googleAuth(
            @Valid @RequestBody GoogleAuthRequest request,
            HttpServletResponse response
    ) {
        GoogleAuthResponse result = authService.authenticateWithGoogle(request);
        if ("AUTHENTICATED".equals(result.status()) && result.refreshToken() != null) {
            authCookieHelper.writeRefreshCookie(response, result.refreshToken(), Boolean.TRUE.equals(request.rememberMe()));
            return ResponseEntity.ok(new GoogleAuthResponse(
                    result.status(),
                    result.accessToken(),
                    null,
                    result.userProfile(),
                    null
            ));
        }
        return ResponseEntity.ok(result);
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(
            @CookieValue(name = AuthCookieHelper.REFRESH_COOKIE_NAME, required = false) String cookieToken,
            @RequestBody(required = false) RefreshRequest body,
            HttpServletResponse response
    ) {
        String token = (cookieToken != null && !cookieToken.isBlank())
                ? cookieToken
                : (body != null ? body.refreshToken() : null);
        try {
            AuthService.RefreshResult result = authService.refreshWithRememberState(token);
            authCookieHelper.writeRefreshCookie(response, result.auth().refreshToken(), result.rememberMe());
            return ResponseEntity.ok(stripRefreshToken(result.auth()));
        } catch (ApiException ex) {
            if (ex.getStatus() == HttpStatus.UNAUTHORIZED || ex.getStatus() == HttpStatus.FORBIDDEN) {
                authCookieHelper.clearRefreshCookie(response);
            }
            throw ex;
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletResponse response) {
        authCookieHelper.clearRefreshCookie(response);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<ForgotPasswordResponse> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        return ResponseEntity.ok(authService.forgotPassword(request));
    }

    @PostMapping("/verify-reset-otp")
    public ResponseEntity<VerifyResetOtpResponse> verifyResetOtp(@Valid @RequestBody VerifyResetOtpRequest request) {
        return ResponseEntity.ok(authService.verifyResetOtp(request));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request,
            HttpServletResponse response
    ) {
        authService.resetPassword(request);
        authCookieHelper.clearRefreshCookie(response);
        return ResponseEntity.noContent().build();
    }

    private static AuthResponse stripRefreshToken(AuthResponse auth) {
        return new AuthResponse(auth.accessToken(), null, auth.userProfile());
    }
}
