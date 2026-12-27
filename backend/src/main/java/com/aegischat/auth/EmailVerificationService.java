package com.aegischat.auth;

import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.HexFormat;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * Dịch vụ sinh, lưu đệm Redis và gửi mã OTP 6 chữ số qua Gmail SMTP để xác thực email khi đăng ký.
 *
 * <p>Bất biến bảo mật: chỉ lưu mã băm SHA-256 của OTP trên Redis kèm TTL, so sánh hằng thời gian
 * ({@link MessageDigest#isEqual}) và hủy OTP ngay khi vượt quá số lần thử sai cho phép.
 */
@Slf4j
@Service
public class EmailVerificationService {

    private static final String KEY_HASH_PREFIX = "aegis:email-otp:hash:";
    private static final String KEY_ATTEMPTS_PREFIX = "aegis:email-otp:attempts:";
    private static final String KEY_COOLDOWN_PREFIX = "aegis:email-otp:cooldown:";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final StringRedisTemplate redisTemplate;
    private final JavaMailSender mailSender;
    private final String smtpUsername;
    private final String smtpPassword;
    private final String mailFrom;
    private final long otpTtlSeconds;
    private final long resendCooldownSeconds;
    private final int maxAttempts;

    public EmailVerificationService(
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
        String fallbackFrom = mailFrom == null || mailFrom.isBlank() ? this.smtpUsername : mailFrom.trim();
        this.mailFrom = fallbackFrom;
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

    /**
     * Sinh OTP 6 chữ số, lưu hash SHA-256 trên Redis và gửi email qua Gmail SMTP.
     *
     * <p>Tác động phụ: ghi 3 key OTP/cooldown vào Redis và gửi 1 email SMTP ra ngoài.
     *
     * @throws ApiException 503 nếu chưa cấu hình SMTP hoặc gửi mail thất bại; 429 nếu đang trong cooldown
     */
    public void sendOtp(String rawEmail, String displayName) {
        String email = normalizeEmail(rawEmail);

        // [Bước 1] Kiểm tra cấu hình Gmail SMTP trước khi sinh mã và ghi Redis
        if (smtpUsername.isBlank() || smtpPassword.isBlank()) {
            throw new ApiException(
                    ErrorCode.EXT_MAIL_UNAVAILABLE,
                    "Dịch vụ gửi email chưa được cấu hình (thiếu SMTP_USERNAME / SMTP_PASSWORD trong .env)."
            );
        }

        // [Bước 2] [SECURITY] Chặn gửi lặp trong khoảng thời gian cooldown
        String cooldownKey = KEY_COOLDOWN_PREFIX + email;
        if (Boolean.TRUE.equals(redisTemplate.hasKey(cooldownKey))) {
            throw new ApiException(
                    ErrorCode.AUTH_OTP_COOLDOWN,
                    "Vui lòng đợi " + resendCooldownSeconds + " giây trước khi yêu cầu mã xác thực mới."
            );
        }

        // [Bước 3] Sinh OTP 6 số và lưu hash SHA-256 kèm TTL trên Redis (tránh lộ mã gốc)
        String otp = String.format("%06d", SECURE_RANDOM.nextInt(1_000_000));
        String hashKey = KEY_HASH_PREFIX + email;
        String attemptsKey = KEY_ATTEMPTS_PREFIX + email;

        redisTemplate.opsForValue().set(hashKey, hashOtp(email, otp), Duration.ofSeconds(otpTtlSeconds));
        redisTemplate.delete(attemptsKey);
        redisTemplate.opsForValue().set(cooldownKey, "1", Duration.ofSeconds(resendCooldownSeconds));

        // [Bước 4] Gửi email qua Gmail SMTP; nếu lỗi thì dọn key Redis để người dùng thử lại ngay
        String safeName = (displayName == null || displayName.isBlank()) ? "bạn" : displayName.trim();
        long ttlMinutes = Math.max(1, otpTtlSeconds / 60);

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(mailFrom);
        message.setTo(email);
        message.setSubject("[AegisChat] Mã xác thực email của bạn");
        message.setText(
                "Xin chào " + safeName + ",\n\n"
                        + "Mã xác thực email (OTP) cho tài khoản AegisChat của bạn là: " + otp + "\n\n"
                        + "Mã này có hiệu lực trong " + ttlMinutes + " phút. "
                        + "Vui lòng không chia sẻ mã này cho bất kỳ ai.\n"
                        + "Nếu bạn không thực hiện đăng ký tài khoản, hãy bỏ qua email này.\n\n"
                        + "Trân trọng,\nĐội ngũ AegisChat"
        );

        try {
            mailSender.send(message);
            log.info("Sent email verification OTP to {}", email);
        } catch (MailException ex) {
            clearOtpKeys(email);
            log.error("Failed to send email verification OTP to {}: {}", email, ex.getMessage());
            throw new ApiException(
                    ErrorCode.EXT_MAIL_UNAVAILABLE,
                    "Không thể gửi email xác thực. Vui lòng kiểm tra cấu hình Gmail SMTP và App Password."
            );
        }
    }

    /**
     * Đối chiếu mã OTP 6 số với hash lưu trong Redis, giới hạn số lần nhập sai và xóa key sau khi hợp lệ.
     *
     * @throws ApiException 400 nếu mã hết hạn/không tồn tại hoặc nhập sai; 429 nếu vượt quá số lần thử tối đa
     */
    public void verifyOtp(String rawEmail, String rawCode) {
        String email = normalizeEmail(rawEmail);
        String code = rawCode == null ? "" : rawCode.trim();
        String hashKey = KEY_HASH_PREFIX + email;
        String attemptsKey = KEY_ATTEMPTS_PREFIX + email;

        // [Bước 1] Lấy hash OTP từ Redis
        String storedHash = redisTemplate.opsForValue().get(hashKey);
        if (storedHash == null || storedHash.isBlank()) {
            throw new ApiException(
                    ErrorCode.AUTH_OTP_INVALID,
                    "Mã xác thực đã hết hạn hoặc không tồn tại. Vui lòng gửi lại mã mới."
            );
        }

        // [Bước 2] [SECURITY] Tăng bộ đếm thử sai; vượt ngưỡng thì hủy OTP ngay để chống dò mã 6 số
        Long attempts = redisTemplate.opsForValue().increment(attemptsKey);
        if (attempts != null && attempts == 1L) {
            redisTemplate.expire(attemptsKey, Duration.ofSeconds(otpTtlSeconds));
        }
        if (attempts != null && attempts > maxAttempts) {
            clearOtpKeys(email);
            throw new ApiException(
                    ErrorCode.AUTH_OTP_MAX_ATTEMPTS,
                    "Bạn đã nhập sai quá " + maxAttempts + " lần. Vui lòng yêu cầu mã xác thực mới."
            );
        }

        // [Bước 3] [SECURITY] So sánh hash hằng thời gian
        String candidateHash = hashOtp(email, code);
        boolean matched = MessageDigest.isEqual(
                storedHash.getBytes(StandardCharsets.UTF_8),
                candidateHash.getBytes(StandardCharsets.UTF_8)
        );
        if (!matched) {
            if (attempts != null && attempts >= maxAttempts) {
                clearOtpKeys(email);
                throw new ApiException(
                        ErrorCode.AUTH_OTP_MAX_ATTEMPTS,
                        "Bạn đã nhập sai quá " + maxAttempts + " lần. Vui lòng yêu cầu mã xác thực mới."
                );
            }
            throw new ApiException(ErrorCode.AUTH_OTP_INVALID, "Mã xác thực không chính xác.");
        }

        // [Bước 4] [IDEMPOTENT] Xóa toàn bộ key OTP ngay sau khi xác thực thành công
        clearOtpKeys(email);
    }

    private void clearOtpKeys(String email) {
        redisTemplate.delete(KEY_HASH_PREFIX + email);
        redisTemplate.delete(KEY_ATTEMPTS_PREFIX + email);
        redisTemplate.delete(KEY_COOLDOWN_PREFIX + email);
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    private static String hashOtp(String normalizedEmail, String otp) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest((normalizedEmail + ":" + otp).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
