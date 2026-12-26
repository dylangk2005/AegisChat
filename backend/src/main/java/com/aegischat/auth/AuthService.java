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
 * Nghiệp vụ xác thực JWT, phân loại tài khoản MINOR/ADULT theo ngày sinh và nâng cấp Safe-by-Default.
 *
 * <p>Bất biến bảo mật: Tài khoản dưới 18 tuổi luôn bị khóa {@code LOCKED_STRICT}; khi đủ 18 tuổi chỉ
 * tự động chuyển về {@code ON} (Safe by Default), không tự tắt khiên và giữ nguyên {@code trustScore}.
 */
@Slf4j
@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final UserMapper userMapper;
    private final EmailVerificationService emailVerificationService;
    private final Clock clock;

    @Autowired
    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            UserMapper userMapper,
            EmailVerificationService emailVerificationService
    ) {
        this(userRepository, passwordEncoder, jwtTokenProvider, userMapper, emailVerificationService, Clock.systemUTC());
    }

    /** Constructor dùng trong unit test để cố định {@link Clock} kiểm tra ranh giới tuổi 18. */
    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            EmailVerificationService emailVerificationService,
            Clock clock
    ) {
        this(userRepository, passwordEncoder, jwtTokenProvider, Mappers.getMapper(UserMapper.class), emailVerificationService, clock);
    }

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            UserMapper userMapper,
            EmailVerificationService emailVerificationService,
            Clock clock
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.userMapper = userMapper;
        this.emailVerificationService = emailVerificationService;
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
     *
     * <p>Tác động phụ: ghi bản ghi mới vào {@code users} (rollback nếu gửi SMTP thất bại), ghi hash OTP
     * vào Redis và gửi email xác thực. Chưa cấp JWT cho tới khi hoàn tất {@link #verifyEmail}.
     *
     * @throws ApiException 409 nếu trùng username hoặc email; 400 nếu ngày sinh không hợp lệ; 503 nếu gửi mail lỗi
     */
    @Transactional
    public RegisterResponse register(RegisterRequest req) {
        String normalizedUsername = req.username().trim();
        String normalizedEmail = req.email().trim().toLowerCase();

        // [Bước 1] Kiểm tra trùng username và email đã chuẩn hóa
        if (userRepository.findByUsername(normalizedUsername).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "Username already exists.");
        }
        if (userRepository.findByEmail(normalizedEmail).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "Email already exists.");
        }

        // [Bước 2] [SECURITY] Phân loại MINOR (<18 -> LOCKED_STRICT) vs ADULT (>=18 -> ON)
        int age = calculateAge(req.dateOfBirth());
        AccountType accountType = age < 18 ? AccountType.MINOR : AccountType.ADULT;
        PersonalShield shield = accountType == AccountType.MINOR ? PersonalShield.LOCKED_STRICT : PersonalShield.ON;

        // [Bước 3] Map dữ liệu đầu vào qua MapStruct và gán trạng thái emailVerified = false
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

        // [Bước 4] Gửi mã OTP 6 số qua Gmail SMTP (lỗi SMTP sẽ rollback luôn bản ghi user vừa tạo)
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
     * Xác thực mã OTP email, kích hoạt tài khoản và cấp luôn cặp Access/Refresh JWT.
     *
     * @throws ApiException 404 nếu không thấy email; 409 nếu đã xác thực; 400/429 nếu mã sai/hết hạn/quá lượt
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
        return issueTokens(saved);
    }

    /**
     * Gửi lại mã OTP 6 chữ số cho tài khoản chưa xác thực (tuân theo cooldown Redis).
     *
     * @throws ApiException 404 nếu không thấy email; 409 nếu đã xác thực; 429 nếu gửi quá nhanh; 503 nếu SMTP lỗi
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
     *
     * @throws ApiException 401 nếu sai mật khẩu/tài khoản; 403 nếu bị ban vĩnh viễn hoặc đang tạm khóa
     */
    @Transactional
    public AuthResponse login(LoginRequest req) {
        // [Bước 1] Tra cứu user và kiểm tra BCrypt hash
        UserEntity user = userRepository.findByUsernameOrEmail(req.usernameOrEmail().trim())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid credentials."));

        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid credentials.");
        }
        // [Bước 2] [SECURITY] Chặn tài khoản BANNED vĩnh viễn, chưa xác thực email hoặc TEMP_BANNED còn hạn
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
            // Hết hạn tạm khóa -> khôi phục về MONITORED với trustScore = 20 để có thể chat nhưng vẫn bị giám sát
            user.setTrustScore(20);
            user.setAccountStatus(AccountStatus.MONITORED);
            user.setBannedUntil(null);
            user.setBanReason(null);
        }

        // [Bước 3] Kiểm tra sinh nhật đủ 18 tuổi để nâng MINOR -> ADULT (giữ nguyên trustScore)
        upgradeMinorIfEligible(user);
        user.setLastSeenAt(now);
        return issueTokens(userRepository.save(user));
    }

    /** Cấp lại cặp token mới từ Refresh JWT hợp lệ. */
    public AuthResponse refresh(RefreshRequest req) {
        JwtTokenProvider.JwtClaims claims;
        try {
            claims = jwtTokenProvider.parseAndVerify(req.refreshToken());
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid or expired refresh token.");
        }
        if (!"refresh".equals(claims.type())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Token is not a refresh token.");
        }
        UserEntity user = userRepository.findById(claims.userId())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found."));
        if (!user.isActive() || user.getAccountStatus() == AccountStatus.BANNED) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Account inactive or banned.");
        }
        return issueTokens(user);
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
     *
     * @throws ApiException 403 nếu là tài khoản {@code MINOR}; 400 nếu ADULT gửi {@code LOCKED_STRICT}
     */
    @Transactional
    public UserProfileDto updateShield(UUID userId, PersonalShield requestedShield) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found."));
        // [SECURITY] Tài khoản MINOR không bao giờ được tự thay đổi hoặc tắt khiên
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
     * Cập nhật tên hiển thị của người dùng hiện tại (khóa sửa ngày sinh/username/email tại endpoint này).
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
     * Đổi mật khẩu sau khi xác thực mật khẩu hiện tại bằng BCrypt và đảm bảo mật khẩu mới khác mật khẩu cũ.
     */
    @Transactional
    public void changePassword(UUID userId, String currentPassword, String newPassword) {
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
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
    }

    private AuthResponse issueTokens(UserEntity user) {
        String access = jwtTokenProvider.generateAccessToken(user.getId(), user.getUsername(), user.getRole());
        String refresh = jwtTokenProvider.generateRefreshToken(user.getId(), user.getUsername(), user.getRole());
        return new AuthResponse(access, refresh, userMapper.toProfileDto(user));
    }
}
