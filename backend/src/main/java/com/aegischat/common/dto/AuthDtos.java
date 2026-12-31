package com.aegischat.common.dto;

import com.aegischat.common.enums.AccountStatus;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.PersonalShield;
import com.aegischat.common.enums.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Bộ DTO xác thực, hồ sơ cá nhân, quên mật khẩu và tìm kiếm người dùng.
 */
public final class AuthDtos {

    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank String username,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8, max = 128) String password,
            @NotNull LocalDate dateOfBirth,
            String displayName
    ) {}

    public record LoginRequest(
            @NotBlank String usernameOrEmail,
            @NotBlank String password,
            Boolean rememberMe
    ) {
        public LoginRequest(String usernameOrEmail, String password) {
            this(usernameOrEmail, password, false);
        }
    }

    public record RefreshRequest(String refreshToken) {}

    public record VerifyEmailRequest(
            @NotBlank @Email String email,
            @NotBlank @Pattern(regexp = "\\d{6}", message = "OTP must be 6 digits") String code
    ) {}

    public record ResendVerificationRequest(
            @NotBlank @Email String email
    ) {}

    public record ForgotPasswordRequest(
            @NotBlank @Email String email
    ) {}

    public record ForgotPasswordResponse(
            String email,
            long expiresInSeconds,
            long resendCooldownSeconds,
            String message
    ) {}

    public record VerifyResetOtpRequest(
            @NotBlank @Email String email,
            @NotBlank @Pattern(regexp = "\\d{6}", message = "OTP must be 6 digits") String code
    ) {}

    public record VerifyResetOtpResponse(
            String resetToken,
            long expiresInSeconds,
            String message
    ) {}

    public record ResetPasswordRequest(
            @NotBlank @Email String email,
            @NotBlank String resetToken,
            @NotBlank @Size(min = 8, max = 128) String newPassword
    ) {}

    public record RegisterResponse(
            boolean verificationRequired,
            String email,
            long expiresInSeconds,
            long resendCooldownSeconds,
            String message
    ) {}

    public record UpdateShieldRequest(@NotNull PersonalShield personalShield) {}

    public record UpdateProfileRequest(
            @NotBlank @Size(min = 2, max = 50) String displayName
    ) {}

    public record ChangePasswordRequest(
            @NotBlank String currentPassword,
            @NotBlank @Size(min = 8, max = 128) String newPassword
    ) {}

    public record UserProfileDto(
            UUID id,
            String username,
            String displayName,
            String email,
            LocalDate dateOfBirth,
            String avatarObjectKey,
            AccountType accountType,
            Role role,
            PersonalShield personalShield,
            boolean allowStrangerMessages,
            int trustScore,
            AccountStatus accountStatus,
            Instant bannedUntil,
            Instant mediaRestrictedUntil,
            boolean emailVerified
    ) {}

    public record UserSearchItemDto(
            UUID id,
            String username,
            String displayName,
            String avatarObjectKey,
            AccountType accountType,
            boolean allowStrangerMessages
    ) {}

    public record AuthResponse(
            String accessToken,
            String refreshToken,
            UserProfileDto userProfile
    ) {}

    public record GoogleAuthRequest(
            @NotBlank String idToken,
            Boolean rememberMe,
            LocalDate dateOfBirth,
            String username,
            String displayName
    ) {}

    public record GoogleOnboardingInfo(
            String email,
            String displayName,
            String suggestedUsername
    ) {}

    public record GoogleAuthResponse(
            String status,
            String accessToken,
            String refreshToken,
            UserProfileDto userProfile,
            GoogleOnboardingInfo onboarding
    ) {}

    public record GoogleConfigResponse(
            boolean enabled,
            String clientId
    ) {}
}
