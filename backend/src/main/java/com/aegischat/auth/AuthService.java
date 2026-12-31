package com.aegischat.auth;

import com.aegischat.common.dto.AuthDtos.*;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountStatus;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.PersonalShield;
import com.aegischat.common.enums.Role;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.common.mapper.UserMapper;
import com.aegischat.config.JwtTokenProvider;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.mapstruct.factory.Mappers;
import org.springframework.beans.factory.annotation.Autowired;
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

    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[a-zA-Z0-9_]{3,30}$");
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final UserMapper userMapper;
    private final EmailVerificationService emailVerificationService;
    private final PasswordResetService passwordResetService;
    private final TokenRevocationService tokenRevocationService;
    private final GoogleTokenVerifier googleTokenVerifier;
    private final AvatarService avatarService;
    private final Clock clock;

    @Autowired
    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            UserMapper userMapper,
            EmailVerificationService emailVerificationService,
            PasswordResetService passwordResetService,
            TokenRevocationService tokenRevocationService,
            GoogleTokenVerifier googleTokenVerifier,
            AvatarService avatarService
    ) {
        this(
                userRepository,
                passwordEncoder,
                jwtTokenProvider,
                userMapper,
                emailVerificationService,
                passwordResetService,
                tokenRevocationService,
                googleTokenVerifier,
                avatarService,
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
                null,
                null,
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
            GoogleTokenVerifier googleTokenVerifier,
            AvatarService avatarService,
            Clock clock
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.userMapper = userMapper;
        this.emailVerificationService = emailVerificationService;
        this.passwordResetService = passwordResetService;
        this.tokenRevocationService = tokenRevocationService;
        this.googleTokenVerifier = googleTokenVerifier;
        this.avatarService = avatarService;
        this.clock = clock;
    }

    /** Trả về trạng thái cấu hình Google Sign-In công khai cho frontend. */
    public GoogleConfigResponse getGoogleConfig() {
        boolean enabled = googleTokenVerifier != null && googleTokenVerifier.isEnabled();
        return new GoogleConfigResponse(enabled, enabled ? googleTokenVerifier.getClientId() : "");
    }

    /**
     * Đăng nhập hoặc đăng ký bằng Google ID Token.
     *
     * <p>Nếu là tài khoản mới chưa cung cấp ngày sinh, trả {@code status = NEEDS_ONBOARDING} để bảo toàn
     * bất biến phân loại {@code MINOR}/{@code ADULT} và khóa {@code LOCKED_STRICT} cho người dưới 18 tuổi.
     */
    @Transactional
    public GoogleAuthResponse authenticateWithGoogle(GoogleAuthRequest req) {
        if (googleTokenVerifier == null || !googleTokenVerifier.isEnabled()) {
            throw new ApiException(ErrorCode.COMMON_BAD_REQUEST, "Chức năng đăng nhập bằng Google chưa được cấu hình.");
        }
        GoogleTokenVerifier.GoogleIdentity identity = googleTokenVerifier.verify(req.idToken());
        Instant now = Instant.now(clock);
        boolean rememberMe = Boolean.TRUE.equals(req.rememberMe());

        UserEntity existing = userRepository.findByGoogleSub(identity.sub())
                .or(() -> userRepository.findByEmail(identity.email()))
                .orElse(null);

        if (existing != null) {
            if (!existing.isActive() || existing.getAccountStatus() == AccountStatus.BANNED) {
                throw new ApiException(ErrorCode.AUTH_ACCOUNT_BANNED);
            }
            if (existing.getAccountStatus() == AccountStatus.TEMP_BANNED) {
                if (existing.getBannedUntil() != null && existing.getBannedUntil().isAfter(now)) {
                    throw new ApiException(
                            ErrorCode.AUTH_ACCOUNT_TEMP_BANNED,
                            "Tài khoản đang bị tạm khóa đến " + existing.getBannedUntil(),
                            Map.of("bannedUntil", existing.getBannedUntil().toString())
                    );
                }
                existing.setTrustScore(20);
                existing.setAccountStatus(AccountStatus.MONITORED);
                existing.setBannedUntil(null);
                existing.setBanReason(null);
            }
            if (existing.getGoogleSub() == null || existing.getGoogleSub().isBlank()) {
                existing.setGoogleSub(identity.sub());
            }
            if ((existing.getAvatarObjectKey() == null || existing.getAvatarObjectKey().isBlank())
                    && avatarService != null
                    && identity.pictureUrl() != null) {
                String importedAvatarKey = avatarService.tryImportGoogleAvatar(existing.getId(), identity.pictureUrl());
                if (importedAvatarKey != null) {
                    existing.setAvatarObjectKey(importedAvatarKey);
                }
            }
            existing.setEmailVerified(true);
            upgradeMinorIfEligible(existing);
            existing.setLastSeenAt(now);
            AuthResponse auth = issueTokens(userRepository.save(existing), rememberMe);
            return new GoogleAuthResponse("AUTHENTICATED", auth.accessToken(), auth.refreshToken(), auth.userProfile(), null);
        }

        if (req.dateOfBirth() == null) {
            String suggested = generateUniqueUsername(identity.email());
            return new GoogleAuthResponse(
                    "NEEDS_ONBOARDING",
                    null,
                    null,
                    null,
                    new GoogleOnboardingInfo(identity.email(), identity.displayName(), suggested)
            );
        }

        String username = req.username() != null ? req.username().trim() : generateUniqueUsername(identity.email());
        if (!USERNAME_PATTERN.matcher(username).matches()) {
            throw new ApiException(
                    ErrorCode.COMMON_BAD_REQUEST,
                    "Tên đăng nhập gồm 3–30 ký tự chữ, số hoặc dấu gạch dưới (_)."
            );
        }
        if (userRepository.findByUsername(username).isPresent()) {
            throw new ApiException(ErrorCode.AUTH_USERNAME_EXISTS);
        }

        int age = calculateAge(req.dateOfBirth());
        AccountType accountType = age < 18 ? AccountType.MINOR : AccountType.ADULT;
        PersonalShield shield = accountType == AccountType.MINOR ? PersonalShield.LOCKED_STRICT : PersonalShield.ON;
        String displayName = (req.displayName() != null && !req.displayName().isBlank())
                ? req.displayName().trim()
                : identity.displayName();
        if (displayName.length() > 50) {
            displayName = displayName.substring(0, 50).trim();
        }
        if (displayName.length() < 2) {
            displayName = username;
        }

        byte[] randBytes = new byte[32];
        SECURE_RANDOM.nextBytes(randBytes);
        String randomPassword = Base64.getUrlEncoder().withoutPadding().encodeToString(randBytes);

        UserEntity created = UserEntity.builder()
                .username(username)
                .displayName(displayName)
                .email(identity.email())
                .emailVerified(true)
                .googleSub(identity.sub())
                .passwordHash(passwordEncoder.encode(randomPassword))
                .dateOfBirth(req.dateOfBirth())
                .accountType(accountType)
                .role(Role.USER)
                .personalShield(shield)
                .trustScore(100)
                .accountStatus(AccountStatus.GOOD)
                .lastSeenAt(now)
                .build();
        UserEntity saved = userRepository.save(created);
        if (avatarService != null && identity.pictureUrl() != null) {
            String importedAvatarKey = avatarService.tryImportGoogleAvatar(saved.getId(), identity.pictureUrl());
            if (importedAvatarKey != null) {
                saved.setAvatarObjectKey(importedAvatarKey);
                saved = userRepository.save(saved);
            }
        }
        log.info("Registered Google user username={} accountType={} shield={}", saved.getUsername(), accountType, shield);
        AuthResponse auth = issueTokens(saved, rememberMe);
        return new GoogleAuthResponse("AUTHENTICATED", auth.accessToken(), auth.refreshToken(), auth.userProfile(), null);
    }

    private String generateUniqueUsername(String email) {
        String local = email.contains("@") ? email.substring(0, email.indexOf('@')) : email;
        String cleaned = local.toLowerCase().replaceAll("[^a-z0-9_]", "");
        if (cleaned.length() < 3) {
            cleaned = (cleaned + "user").substring(0, 4);
        }
        if (cleaned.length() > 24) {
            cleaned = cleaned.substring(0, 24);
        }
        String candidate = cleaned;
        int attempt = 0;
        while (userRepository.findByUsername(candidate).isPresent() && attempt < 20) {
            int suffix = 100 + SECURE_RANDOM.nextInt(9000);
            candidate = cleaned + suffix;
            attempt++;
        }
        return candidate;
    }

    /**
     * Tính số tuổi nguyên hiện tại dựa trên {@code dateOfBirth} và đồng hồ hệ thống.
     *
     * @throws ApiException 400 nếu ngày sinh ở tương lai
     */
    public int calculateAge(LocalDate dateOfBirth) {
        LocalDate today = LocalDate.now(clock);
        if (dateOfBirth.isAfter(today)) {
            throw new ApiException(ErrorCode.AUTH_INVALID_DOB, "Ngày sinh không được ở tương lai.");
        }
        return Period.between(dateOfBirth, today).getYears();
    }

    /**
     * Đăng ký tài khoản mới ở trạng thái chưa xác thực email và gửi mã OTP 6 chữ số qua Gmail SMTP.
     */
    @Transactional
    public RegisterResponse register(RegisterRequest req) {
        PasswordPolicy.validateOrThrow(req.password());
        String normalizedUsername = req.username().trim();
        String normalizedEmail = req.email().trim().toLowerCase();

        if (userRepository.findByUsername(normalizedUsername).isPresent()) {
            throw new ApiException(ErrorCode.AUTH_USERNAME_EXISTS);
        }
        if (userRepository.findByEmail(normalizedEmail).isPresent()) {
            throw new ApiException(ErrorCode.AUTH_EMAIL_EXISTS);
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
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND, "Không tìm thấy tài khoản với email này."));

        if (user.isEmailVerified()) {
            throw new ApiException(ErrorCode.AUTH_EMAIL_ALREADY_VERIFIED);
        }
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(ErrorCode.AUTH_ACCOUNT_BANNED);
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
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND, "Không tìm thấy tài khoản với email này."));

        if (user.isEmailVerified()) {
            throw new ApiException(ErrorCode.AUTH_EMAIL_ALREADY_VERIFIED);
        }
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(ErrorCode.AUTH_ACCOUNT_BANNED);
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
                .orElseThrow(() -> new ApiException(ErrorCode.AUTH_INVALID_CREDENTIALS));

        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new ApiException(ErrorCode.AUTH_INVALID_CREDENTIALS);
        }
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(ErrorCode.AUTH_ACCOUNT_BANNED);
        }
        if (!user.isEmailVerified()) {
            throw new ApiException(
                    ErrorCode.AUTH_EMAIL_NOT_VERIFIED,
                    "Email chưa được xác thực. Vui lòng nhập mã OTP đã gửi về " + user.getEmail(),
                    Map.of("email", user.getEmail())
            );
        }

        Instant now = Instant.now(clock);
        if (user.getAccountStatus() == AccountStatus.TEMP_BANNED) {
            if (user.getBannedUntil() != null && user.getBannedUntil().isAfter(now)) {
                throw new ApiException(
                        ErrorCode.AUTH_ACCOUNT_TEMP_BANNED,
                        "Tài khoản đang bị tạm khóa đến " + user.getBannedUntil(),
                        Map.of("bannedUntil", user.getBannedUntil().toString())
                );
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
            throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
        }
        JwtTokenProvider.JwtClaims claims;
        try {
            claims = jwtTokenProvider.parseAndVerify(rawRefreshToken);
        } catch (IllegalArgumentException ex) {
            throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
        }
        if (!"refresh".equals(claims.type())) {
            throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
        }
        if (tokenRevocationService != null && tokenRevocationService.isTokenRevoked(claims.userId(), claims.issuedAtMs())) {
            throw new ApiException(ErrorCode.AUTH_SESSION_REVOKED);
        }
        UserEntity user = userRepository.findById(claims.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.AUTH_REFRESH_INVALID));
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(ErrorCode.AUTH_ACCOUNT_BANNED);
        }
        if (user.getPasswordChangedAt() != null
                && claims.issuedAtMs() < user.getPasswordChangedAt().toEpochMilli()) {
            if (tokenRevocationService != null) {
                tokenRevocationService.markPasswordChanged(user.getId(), user.getPasswordChangedAt());
            }
            throw new ApiException(ErrorCode.AUTH_SESSION_REVOKED);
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
            throw new ApiException(ErrorCode.EXT_MAIL_UNAVAILABLE, "Dịch vụ đặt lại mật khẩu chưa sẵn sàng.");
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
            throw new ApiException(ErrorCode.EXT_MAIL_UNAVAILABLE, "Dịch vụ đặt lại mật khẩu chưa sẵn sàng.");
        }
        PasswordPolicy.validateOrThrow(req.newPassword());
        String normalizedEmail = req.email().trim().toLowerCase();
        passwordResetService.consumeResetToken(normalizedEmail, req.resetToken());

        UserEntity user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ApiException(ErrorCode.AUTH_RESET_TOKEN_INVALID, "Không thể đặt lại mật khẩu cho tài khoản này."));
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(ErrorCode.AUTH_ACCOUNT_BANNED);
        }
        if (passwordEncoder.matches(req.newPassword(), user.getPasswordHash())) {
            throw new ApiException(ErrorCode.AUTH_PASSWORD_UNCHANGED);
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
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));
        return userMapper.toProfileDto(user);
    }

    /**
     * Cập nhật chế độ Khiên Bảo Vệ Cá Nhân ({@code ON}/{@code OFF}).
     */
    @Transactional
    public UserProfileDto updateShield(UUID userId, PersonalShield requestedShield) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));
        if (user.getAccountType() == AccountType.MINOR) {
            throw new ApiException(ErrorCode.USER_MINOR_SHIELD_LOCKED);
        }
        if (requestedShield == PersonalShield.LOCKED_STRICT) {
            throw new ApiException(ErrorCode.USER_INVALID_SHIELD, "Tài khoản người lớn chỉ có thể chọn ON hoặc OFF.");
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
            throw new ApiException(ErrorCode.USER_INVALID_DISPLAY_NAME, "Tên hiển thị phải từ 2 đến 50 ký tự.");
        }
        if (clean.indexOf('<') >= 0 || clean.indexOf('>') >= 0) {
            throw new ApiException(ErrorCode.USER_INVALID_DISPLAY_NAME, "Tên hiển thị không được chứa ký tự '<' hoặc '>'.");
        }
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));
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
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));
        if (currentPassword == null || !passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new ApiException(ErrorCode.AUTH_PASSWORD_INCORRECT);
        }
        PasswordPolicy.validateOrThrow(newPassword);
        if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
            throw new ApiException(ErrorCode.AUTH_PASSWORD_UNCHANGED);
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
