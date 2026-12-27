package com.aegischat.auth;

import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * Dịch vụ OTP 6 chữ số & {@code resetToken} dùng 1 lần cho luồng Quên mật khẩu (prefix Redis riêng biệt).
 *
 * <p>Bất biến bảo mật: chỉ lưu mã băm SHA-256 trên Redis kèm TTL, so sánh hằng thời gian, giới hạn 5 lần thử sai
 * và hủy ngay {@code resetToken} sau khi đặt lại mật khẩu thành công.
 */
@Slf4j
@Service
public class PasswordResetService {

    private static final String KEY_HASH_PREFIX = "aegis:pwd-reset:hash:";
    private static final String KEY_ATTEMPTS_PREFIX = "aegis:pwd-reset:attempts:";
    private static final String KEY_COOLDOWN_PREFIX = "aegis:pwd-reset:cooldown:";
    private static final String KEY_TOKEN_PREFIX = "aegis:pwd-reset:token:";
    private static final long RESET_TOKEN_TTL_SECONDS = 300L; // 5 minutes
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final StringRedisTemplate redisTemplate;
    private final JavaMailSender mailSender;
    private final String smtpUsername;
    private final String smtpPassword;
    private final String mailFrom;
    private final long otpTtlSeconds;
    private final long resendCooldownSeconds;
    private final int maxAttempts;

    public PasswordResetService(
            StringRedisTemplate redisTemplate,
            JavaMailSender mailSender,
            @Value("${spring.mail.username:}") String smtpUsername,
            @Value("${spring.mail.password:}") String smtpPassword,
            @Value("${aegis.mail.from:}") String mailFrom,
            @Value("${aegis.mail.otp-ttl-seconds:600}") long otpTtlSeconds,
            @Value("${aegis.mail.otp-resend-cooldown-seconds:60}") long resendCooldownSeconds,
            @Value("${aegis.mail.otp-max-attempts:5}") int maxAttempts
    ) {
        this.redisTemplate = redisTemplate;
        this.mailSender = mailSender;
        this.smtpUsername = smtpUsername == null ? "" : smtpUsername.trim();
        this.smtpPassword = smtpPassword == null ? "" : smtpPassword.trim();
        this.mailFrom = (mailFrom == null || mailFrom.isBlank()) ? this.smtpUsername : mailFrom.trim();
        this.otpTtlSeconds = otpTtlSeconds;
        this.resendCooldownSeconds = resendCooldownSeconds;
        this.maxAttempts = maxAttempts;
    }

    public long getOtpTtlSeconds() {
        return otpTtlSeconds;
    }

    public long getResendCooldownSeconds() {
        return resendCooldownSeconds;
    }

    public long getResetTokenTtlSeconds() {
        return RESET_TOKEN_TTL_SECONDS;
    }

    /**
     * Gửi mã OTP đặt lại mật khẩu 6 chữ số tới email đã đăng ký (tôn trọng cooldown chống spam).
     */
    public void sendResetOtp(String rawEmail, String displayName) {
        String email = normalizeEmail(rawEmail);

        if (smtpUsername.isBlank() || smtpPassword.isBlank()) {
            log.warn("Password reset email skipped for {}: SMTP credentials are not configured.", email);
            return;
        }

        String cooldownKey = KEY_COOLDOWN_PREFIX + email;
        if (Boolean.TRUE.equals(redisTemplate.hasKey(cooldownKey))) {
            // Báo trung tính: không lộ tần suất hay trạng thái tồn tại email
            return;
        }

        String otp = String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
        redisTemplate.opsForValue().set(
                KEY_HASH_PREFIX + email,
                sha256Hex(email + ":" + otp),
                Duration.ofSeconds(otpTtlSeconds)
        );
        redisTemplate.delete(KEY_ATTEMPTS_PREFIX + email);
        redisTemplate.opsForValue().set(cooldownKey, "1", Duration.ofSeconds(resendCooldownSeconds));

        String safeName = (displayName == null || displayName.isBlank()) ? "bạn" : displayName.trim();
        long ttlMinutes = Math.max(1, otpTtlSeconds / 60);

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(mailFrom);
        message.setTo(email);
        message.setSubject("[AegisChat] Mã đặt lại mật khẩu của bạn");
        message.setText(
                "Xin chào " + safeName + ",\n\n"
                        + "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản AegisChat của bạn.\n"
                        + "Mã xác nhận (OTP) của bạn là: " + otp + "\n\n"
                        + "Mã có hiệu lực trong " + ttlMinutes + " phút. "
                        + "Vui lòng không chia sẻ mã này cho bất kỳ ai.\n"
                        + "Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này.\n\n"
                        + "Trân trọng,\nĐội ngũ AegisChat"
        );

        try {
            mailSender.send(message);
            log.info("Sent password reset OTP to {}", email);
        } catch (MailException ex) {
            clearOtpKeys(email);
            log.error("Failed to send password reset OTP to {}: {}", email, ex.getMessage());
        }
    }

    /**
     * Đối chiếu mã OTP đặt lại mật khẩu và cấp {@code resetToken} ngẫu nhiên 1 lần (hiệu lực 5 phút).
     */
    public String verifyResetOtp(String rawEmail, String rawCode) {
        String email = normalizeEmail(rawEmail);
        String code = rawCode == null ? "" : rawCode.trim();
        String hashKey = KEY_HASH_PREFIX + email;
        String attemptsKey = KEY_ATTEMPTS_PREFIX + email;

        String storedHash = redisTemplate.opsForValue().get(hashKey);
        if (storedHash == null || storedHash.isBlank()) {
            throw new ApiException(
                    ErrorCode.AUTH_OTP_INVALID,
                    "Mã xác nhận đã hết hạn hoặc không chính xác. Vui lòng kiểm tra lại."
            );
        }

        Long attempts = redisTemplate.opsForValue().increment(attemptsKey);
        if (attempts != null && attempts == 1L) {
            redisTemplate.expire(attemptsKey, Duration.ofSeconds(otpTtlSeconds));
        }
        if (attempts != null && attempts > maxAttempts) {
            clearOtpKeys(email);
            throw new ApiException(
                    ErrorCode.AUTH_OTP_MAX_ATTEMPTS,
                    "Bạn đã nhập sai quá " + maxAttempts + " lần. Vui lòng yêu cầu mã mới."
            );
        }

        String candidateHash = sha256Hex(email + ":" + code);
        boolean matched = MessageDigest.isEqual(
                storedHash.getBytes(StandardCharsets.UTF_8),
                candidateHash.getBytes(StandardCharsets.UTF_8)
        );
        if (!matched) {
            if (attempts != null && attempts >= maxAttempts) {
                clearOtpKeys(email);
                throw new ApiException(
                        ErrorCode.AUTH_OTP_MAX_ATTEMPTS,
                        "Bạn đã nhập sai quá " + maxAttempts + " lần. Vui lòng yêu cầu mã mới."
                );
            }
            throw new ApiException(ErrorCode.AUTH_OTP_INVALID, "Mã xác nhận không chính xác.");
        }

        clearOtpKeys(email);
        byte[] rawBytes = new byte[32];
        SECURE_RANDOM.nextBytes(rawBytes);
        String resetToken = Base64.getUrlEncoder().withoutPadding().encodeToString(rawBytes);
        redisTemplate.opsForValue().set(
                KEY_TOKEN_PREFIX + sha256Hex(resetToken),
                email,
                Duration.ofSeconds(RESET_TOKEN_TTL_SECONDS)
        );
        return resetToken;
    }

    /**
     * Xác thực và hủy ngay {@code resetToken} (one-time use) khớp với email yêu cầu.
     */
    public void consumeResetToken(String rawEmail, String rawResetToken) {
        String email = normalizeEmail(rawEmail);
        String token = rawResetToken == null ? "" : rawResetToken.trim();
        if (token.isEmpty()) {
            throw new ApiException(
                    ErrorCode.AUTH_RESET_TOKEN_INVALID,
                    "Phiên đặt lại mật khẩu đã hết hạn hoặc không hợp lệ. Vui lòng thực hiện lại."
            );
        }
        String tokenKey = KEY_TOKEN_PREFIX + sha256Hex(token);
        String boundEmail = redisTemplate.opsForValue().get(tokenKey);
        if (boundEmail == null || !MessageDigest.isEqual(
                boundEmail.getBytes(StandardCharsets.UTF_8),
                email.getBytes(StandardCharsets.UTF_8)
        )) {
            throw new ApiException(
                    ErrorCode.AUTH_RESET_TOKEN_INVALID,
                    "Phiên đặt lại mật khẩu đã hết hạn hoặc không hợp lệ. Vui lòng thực hiện lại."
            );
        }
        redisTemplate.delete(tokenKey);
    }

    private void clearOtpKeys(String email) {
        redisTemplate.delete(KEY_HASH_PREFIX + email);
        redisTemplate.delete(KEY_ATTEMPTS_PREFIX + email);
        redisTemplate.delete(KEY_COOLDOWN_PREFIX + email);
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    private static String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
