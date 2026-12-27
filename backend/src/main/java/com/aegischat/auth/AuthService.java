package com.aegischat.auth;

import com.aegischat.common.dto.AuthDtos.*;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountStatus;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.PersonalShield;
import com.aegischat.common.enums.Role;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.mapper.UserMapper;
import com.aegischat.config.JwtTokenProvider;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.mapstruct.factory.Mappers;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nghiệp vụ xác thực JWT (hỗ trợ {@code HttpOnly} Cookie + {@code rememberMe}), quên mật khẩu 3 bước,
 * thu hồi toàn bộ phiên cũ khi đổi mật khẩu, phân loại MINOR/ADULT theo ngày sinh và nâng cấp Safe-by-Default.
 *
 * <p>Bất biến bảo mật: Tài khoản dưới 18 tuổi luôn bị khóa {@code LOCKED_STRICT}; khi đủ 18 tuổi chỉ
 * tự động chuyển về {@code ON} (Safe by Default), không tự tắt khiên và giữ nguyên {@code trustScore}.
 */
@Slf4j
@Service
public class AuthService {

    public static final String NEUTRAL_FORGOT_MSG =
            "Nếu email này đã đăng ký AegisChat, chúng tôi đã gửi mã OTP 6 chữ số tới hộp thư của bạn.";

    public record RefreshResult(AuthResponse auth, boolean rememberMe) {}

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final UserMapper userMapper;
    private final EmailVerificationService emailVerificationService;
    private final PasswordResetService passwordResetService;
    private final TokenRevocationService tokenRevocationService;
    private final Clock clock;

    @Autowired
    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            UserMapper userMapper,
            EmailVerificationService emailVerificationService,
            PasswordResetService passwordResetService,
            TokenRevocationService tokenRevocationService
    ) {
        this(
                userRepository,
                passwordEncoder,
                jwtTokenProvider,
                userMapper,
                emailVerificationService,
                passwordResetService,
                tokenRevocationService,
                Clock.systemUTC()
        );
    }

    /** Constructor dùng trong unit test để cố định {@link Clock} kiểm tra ranh giới tuổi 18. */
    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            EmailVerificationService emailVerificationService,
            Clock clock
    ) {
        this(
                userRepository,
                passwordEncoder,
                jwtTokenProvider,
                Mappers.getMapper(UserMapper.class),
                emailVerificationService,
                null,
                null,
                clock
        );
    }

    /** Constructor dùng trong unit test bao gồm quên mật khẩu & thu hồi token. */
    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            EmailVerificationService emailVerificationService,
            PasswordResetService passwordResetService,
            TokenRevocationService tokenRevocationService,
            Clock clock
    ) {
        this(
                userRepository,
                passwordEncoder,
                jwtTokenProvider,
                Mappers.getMapper(UserMapper.class),
                emailVerificationService,
                passwordResetService,
                tokenRevocationService,
                clock
        );
    }

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            UserMapper userMapper,
            EmailVerificationService emailVerificationService,
            PasswordResetService passwordResetService,
            TokenRevocationService tokenRevocationService,
            Clock clock
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.userMapper = userMapper;
        this.emailVerificationService = emailVerificationService;
        this.passwordResetService = passwordResetService;
        this.tokenRevocationService = tokenRevocationService;
        this.clock = clock;
    }

    /**
     * Tính số tuổi nguyên hiện tại dựa trên {@code dateOfBirth} và đồng hồ hệ thống.
     *
     * @throws ApiException 400 nếu ngày sinh ở tương lai
     */
    public int calculateAge(LocalDate dateOfBirth) {
        LocalDate today = LocalDate.now(clock);
        if (dateOfBirth.isAfter(today)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "dateOfBirth cannot be in the future.");
        }
        return Period.between(dateOfBirth, today).getYears();
    }

    /**
     * Đăng ký tài khoản mới ở trạng thái chưa xác thực email và gửi mã OTP 6 chữ số qua Gmail SMTP.
     */
    @Transactional
    public RegisterResponse register(RegisterRequest req) {
        String normalizedUsername = req.username().trim();
        String normalizedEmail = req.email().trim().toLowerCase();

        if (userRepository.findByUsername(normalizedUsername).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "Username already exists.");
        }
        if (userRepository.findByEmail(normalizedEmail).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "Email already exists.");
        }

        int age = calculateAge(req.dateOfBirth());
        AccountType accountType = age < 18 ? AccountType.MINOR : AccountType.ADULT;
        PersonalShield shield = accountType == AccountType.MINOR ? PersonalShield.LOCKED_STRICT : PersonalShield.ON;

        UserEntity user = userMapper.toNewEntity(req);
        user.setUsername(normalizedUsername);
        user.setDisplayName(req.displayName() != null && !req.displayName().isBlank() ? req.displayName().trim() : normalizedUsername);
        user.setEmail(normalizedEmail);
        user.setEmailVerified(false);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setAccountType(accountType);
        user.setRole(Role.USER);
        user.setPersonalShield(shield);
        user.setTrustScore(100);
        user.setAccountStatus(AccountStatus.GOOD);
        user.setLastSeenAt(Instant.now(clock));

        UserEntity saved = userRepository.save(user);

        emailVerificationService.sendOtp(saved.getEmail(), saved.getDisplayName());
        log.info("Registered pending-verification user username={} accountType={} shield={}", saved.getUsername(), accountType, shield);

        return new RegisterResponse(
                true,
                saved.getEmail(),
                emailVerificationService.getOtpTtlSeconds(),
                emailVerificationService.getResendCooldownSeconds(),
                "Mã xác thực OTP 6 chữ số đã được gửi tới email của bạn."
        );
    }

    /**
     * Xác thực mã OTP email, kích hoạt tài khoản và cấp luôn cặp Access/Refresh JWT (Session Cookie).
     */
    @Transactional
    public AuthResponse verifyEmail(VerifyEmailRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        UserEntity user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy tài khoản với email này."));

        if (user.isEmailVerified()) {
            throw new ApiException(HttpStatus.CONFLICT, "Email đã được xác thực trước đó.");
        }
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Account is permanently banned.");
        }

        emailVerificationService.verifyOtp(normalizedEmail, req.code());
        user.setEmailVerified(true);
        user.setLastSeenAt(Instant.now(clock));
        UserEntity saved = userRepository.save(user);
        log.info("Verified email for user username={}", saved.getUsername());
        return issueTokens(saved, false);
    }

    /**
     * Gửi lại mã OTP 6 chữ số cho tài khoản chưa xác thực (tuân theo cooldown Redis).
     */
    @Transactional(readOnly = true)
    public RegisterResponse resendVerification(ResendVerificationRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        UserEntity user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy tài khoản với email này."));

        if (user.isEmailVerified()) {
            throw new ApiException(HttpStatus.CONFLICT, "Email đã được xác thực trước đó.");
        }
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Account is permanently banned.");
        }

        emailVerificationService.sendOtp(user.getEmail(), user.getDisplayName());
        return new RegisterResponse(
                true,
                user.getEmail(),
                emailVerificationService.getOtpTtlSeconds(),
                emailVerificationService.getResendCooldownSeconds(),
                "Đã gửi lại mã xác thực OTP mới tới email của bạn."
        );
    }

    /**
     * Xác thực đăng nhập, tự mở khóa {@code TEMP_BANNED} khi hết hạn và nâng tuổi {@code MINOR -> ADULT}.
     */
    @Transactional
    public AuthResponse login(LoginRequest req) {
        UserEntity user = userRepository.findByUsernameOrEmail(req.usernameOrEmail().trim())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid credentials."));

        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid credentials.");
        }
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Account is permanently banned.");
        }
        if (!user.isEmailVerified()) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "EMAIL_NOT_VERIFIED: Email chưa được xác thực. Vui lòng nhập mã OTP đã gửi về " + user.getEmail()
            );
        }

        Instant now = Instant.now(clock);
        if (user.getAccountStatus() == AccountStatus.TEMP_BANNED) {
            if (user.getBannedUntil() != null && user.getBannedUntil().isAfter(now)) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Account temporarily banned until " + user.getBannedUntil());
            }
            user.setTrustScore(20);
            user.setAccountStatus(AccountStatus.MONITORED);
            user.setBannedUntil(null);
            user.setBanReason(null);
        }

        upgradeMinorIfEligible(user);
        user.setLastSeenAt(now);
        boolean rememberMe = Boolean.TRUE.equals(req.rememberMe());
        return issueTokens(userRepository.save(user), rememberMe);
    }

    /**
     * Cấp lại cặp token xoay vòng từ Refresh JWT hợp lệ (giữ nguyên trạng thái {@code rememberMe}).
     */
    @Transactional(readOnly = true)
    public RefreshResult refreshWithRememberState(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Missing refresh token.");
        }
        JwtTokenProvider.JwtClaims claims;
        try {
            claims = jwtTokenProvider.parseAndVerify(rawRefreshToken);
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid or expired refresh token.");
        }
        if (!"refresh".equals(claims.type())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Token is not a refresh token.");
        }
        if (tokenRevocationService != null && tokenRevocationService.isTokenRevoked(claims.userId(), claims.issuedAtMs())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập đã hết hạn do thay đổi mật khẩu.");
        }
        UserEntity user = userRepository.findById(claims.userId())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found."));
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Account inactive or banned.");
        }
        if (user.getPasswordChangedAt() != null
                && claims.issuedAtMs() < user.getPasswordChangedAt().toEpochMilli()) {
            if (tokenRevocationService != null) {
                tokenRevocationService.markPasswordChanged(user.getId(), user.getPasswordChangedAt());
            }
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập đã hết hạn do thay đổi mật khẩu.");
        }
        return new RefreshResult(issueTokens(user, claims.rememberMe()), claims.rememberMe());
    }

    /** Cấp lại cặp token mới từ Refresh JWT hợp lệ (tương thích chữ ký cũ). */
    public AuthResponse refresh(RefreshRequest req) {
        return refreshWithRememberState(req != null ? req.refreshToken() : null).auth();
    }

    /**
     * Yêu cầu OTP đặt lại mật khẩu (báo trung tính chống dò email tồn tại).
     */
    @Transactional(readOnly = true)
    public ForgotPasswordResponse forgotPassword(ForgotPasswordRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        long ttl = passwordResetService != null ? passwordResetService.getOtpTtlSeconds() : 600L;
        long cooldown = passwordResetService != null ? passwordResetService.getResendCooldownSeconds() : 60L;

        userRepository.findByEmail(normalizedEmail).ifPresent(user -> {
            if (user.isActive() && user.getAccountStatus() != AccountStatus.BANNED && passwordResetService != null) {
                passwordResetService.sendResetOtp(user.getEmail(), user.getDisplayName());
            }
        });

        return new ForgotPasswordResponse(normalizedEmail, ttl, cooldown, NEUTRAL_FORGOT_MSG);
    }

    /**
     * Xác thực mã OTP đặt lại mật khẩu và trả về {@code resetToken} ngắn hạn (5 phút, dùng 1 lần).
     */
    public VerifyResetOtpResponse verifyResetOtp(VerifyResetOtpRequest req) {
        if (passwordResetService == null) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Dịch vụ đặt lại mật khẩu chưa sẵn sàng.");
        }
        String normalizedEmail = req.email().trim().toLowerCase();
        String resetToken = passwordResetService.verifyResetOtp(normalizedEmail, req.code());
        return new VerifyResetOtpResponse(
                resetToken,
                passwordResetService.getResetTokenTtlSeconds(),
                "Xác nhận mã OTP thành công. Vui lòng nhập mật khẩu mới."
        );
    }

    /**
     * Đặt lại mật khẩu mới sau khi tiêu thụ {@code resetToken} và thu hồi toàn bộ phiên đăng nhập cũ.
     */
    @Transactional
    public void resetPassword(ResetPasswordRequest req) {
        if (passwordResetService == null) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Dịch vụ đặt lại mật khẩu chưa sẵn sàng.");
        }
        String normalizedEmail = req.email().trim().toLowerCase();
        passwordResetService.consumeResetToken(normalizedEmail, req.resetToken());

        UserEntity user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Không thể đặt lại mật khẩu cho tài khoản này."));
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Account is permanently banned.");
        }
        if (passwordEncoder.matches(req.newPassword(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu hiện tại.");
        }

        Instant changedAt = Instant.now();
        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        user.setEmailVerified(true);
        user.setPasswordChangedAt(changedAt);
        userRepository.save(user);

        if (tokenRevocationService != null) {
            tokenRevocationService.markPasswordChanged(user.getId(), changedAt);
        }
        log.info("Password reset completed and old sessions revoked for username={}", user.getUsername());
    }

    /**
     * [SECURITY] Nâng hạng MINOR -> ADULT khi đủ 18 tuổi; mặc định bật khiên {@code ON} (Safe by Default).
     */
    public boolean upgradeMinorIfEligible(UserEntity user) {
        if (user.getAccountType() == AccountType.MINOR && calculateAge(user.getDateOfBirth()) >= 18) {
            user.setAccountType(AccountType.ADULT);
            user.setPersonalShield(PersonalShield.ON);
            return true;
        }
        return false;
    }

    /** Lấy hồ sơ người dùng theo {@code userId}. */
    @Transactional(readOnly = true)
    public UserProfileDto getProfile(UUID userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));
        return userMapper.toProfileDto(user);
    }

    /**
     * Cập nhật chế độ Khiên Bảo Vệ Cá Nhân ({@code ON}/{@code OFF}).
     */
    @Transactional
    public UserProfileDto updateShield(UUID userId, PersonalShield requestedShield) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));
        if (user.getAccountType() == AccountType.MINOR) {
            throw new ApiException(HttpStatus.FORBIDDEN, "MINOR accounts have personal_shield locked strictly.");
        }
        if (requestedShield == PersonalShield.LOCKED_STRICT) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "ADULT accounts can only toggle ON or OFF.");
        }
        user.setPersonalShield(requestedShield);
        return userMapper.toProfileDto(userRepository.save(user));
    }

    /**
     * Cập nhật tên hiển thị của người dùng hiện tại.
     */
    @Transactional
    public UserProfileDto updateProfile(UUID userId, String rawDisplayName) {
        String clean = rawDisplayName == null ? "" : rawDisplayName.trim();
        if (clean.length() < 2 || clean.length() > 50) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Tên hiển thị phải từ 2 đến 50 ký tự.");
        }
        if (clean.indexOf('<') >= 0 || clean.indexOf('>') >= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Tên hiển thị không được chứa ký tự '<' hoặc '>'.");
        }
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));
        user.setDisplayName(clean);
        return userMapper.toProfileDto(userRepository.save(user));
    }

    /**
     * Đổi mật khẩu (tương thích chữ ký cũ).
     */
    @Transactional
    public void changePassword(UUID userId, String currentPassword, String newPassword) {
        changePassword(userId, currentPassword, newPassword, false);
    }

    /**
     * Đổi mật khẩu, thu hồi mọi thiết bị cũ và trả về cặp token mới cho phiên hiện tại.
     */
    @Transactional
    public AuthResponse changePassword(UUID userId, String currentPassword, String newPassword, boolean rememberMe) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));
        if (currentPassword == null || !passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Mật khẩu hiện tại không chính xác.");
        }
        if (newPassword == null || newPassword.length() < 8 || newPassword.length() > 128) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Mật khẩu mới phải từ 8 đến 128 ký tự.");
        }
        if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu hiện tại.");
        }

        Instant changedAt = Instant.now();
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setPasswordChangedAt(changedAt);
        UserEntity saved = userRepository.save(user);

        if (tokenRevocationService != null) {
            tokenRevocationService.markPasswordChanged(saved.getId(), changedAt);
        }
        return issueTokens(saved, rememberMe);
    }

    private AuthResponse issueTokens(UserEntity user, boolean rememberMe) {
        String access = jwtTokenProvider.generateAccessToken(user.getId(), user.getUsername(), user.getRole());
        String refresh = jwtTokenProvider.generateRefreshToken(user.getId(), user.getUsername(), user.getRole(), rememberMe);
        return new AuthResponse(access, refresh, userMapper.toProfileDto(user));
    }
}
