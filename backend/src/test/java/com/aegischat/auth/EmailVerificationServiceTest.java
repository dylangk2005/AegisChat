package com.aegischat.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.aegischat.common.exception.ApiException;
import jakarta.mail.BodyPart;
import jakarta.mail.Multipart;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.time.Duration;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

@ExtendWith(MockitoExtension.class)
class EmailVerificationServiceTest {

    @Mock
    private StringRedisTemplate redisTemplate;
    @Mock
    private ValueOperations<String, String> valueOps;
    @Mock
    private JavaMailSender mailSender;

    private EmailVerificationService service;

    @BeforeEach
    void setUp() {
        lenient().when(redisTemplate.opsForValue()).thenReturn(valueOps);
        lenient().when(mailSender.createMimeMessage()).thenAnswer(inv -> new MimeMessage((Session) null));
        service = new EmailVerificationService(
                redisTemplate,
                mailSender,
                "sender@gmail.com",
                "abcd efgh ijkl mnop",
                "sender@gmail.com",
                600L,
                60L,
                5
        );
    }

    @Test
    void sendAndVerifyOtpSucceedsAndClearsKeys() throws Exception {
        String email = "User@Gmail.com";
        when(redisTemplate.hasKey("aegis:email-otp:cooldown:user@gmail.com")).thenReturn(false);

        service.sendOtp(email, "Minh Tâm <script>alert(1)</script>");

        ArgumentCaptor<MimeMessage> mailCaptor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(mailCaptor.capture());
        MimeMessage mime = mailCaptor.getValue();
        mime.saveChanges();
        String plainText = extractPart(mime.getContent(), "text/plain");
        String htmlBody = extractPart(mime.getContent(), "text/html");
        assertNotNull(plainText, "Email must include text/plain fallback");
        assertNotNull(htmlBody, "Email must include text/html body");
        assertFalse(plainText.contains(";"), "Plain text must not contain semicolons");
        assertFalse(plainText.contains("—"), "Plain text must not contain em-dashes");
        assertTrue(htmlBody.contains("#2563EB"), "HTML should use Aegis Ice brand blue");
        assertTrue(htmlBody.contains("#EFF6FF"), "HTML should use Aegis Ice OTP box background");
        assertFalse(htmlBody.contains("<script>"), "Display name must be HTML-escaped");
        assertTrue(htmlBody.contains("&lt;script&gt;"), "Display name script tag must be escaped");
        assertEquals("Mã xác thực tài khoản AegisChat của bạn", mime.getSubject());
        assertEquals("AegisChat", ((jakarta.mail.internet.InternetAddress) mime.getFrom()[0]).getPersonal());

        Matcher m = Pattern.compile("\\b(\\d{6})\\b").matcher(plainText);
        assertTrue(m.find(), "Email plain text should contain a 6-digit OTP");
        String otp = m.group(1);
        assertTrue(htmlBody.contains(otp), "HTML body should contain the exact same 6-digit OTP");

        ArgumentCaptor<String> hashCaptor = ArgumentCaptor.forClass(String.class);
        verify(valueOps).set(eq("aegis:email-otp:hash:user@gmail.com"), hashCaptor.capture(), eq(Duration.ofSeconds(600)));
        String storedHash = hashCaptor.getValue();
        assertNotEquals(otp, storedHash, "Redis must store SHA-256 hash, not plaintext OTP");

        when(valueOps.get("aegis:email-otp:hash:user@gmail.com")).thenReturn(storedHash);
        when(valueOps.increment("aegis:email-otp:attempts:user@gmail.com")).thenReturn(1L);

        assertDoesNotThrow(() -> service.verifyOtp(email, otp));
        verify(redisTemplate, atLeastOnce()).delete("aegis:email-otp:hash:user@gmail.com");
    }

    @Test
    void sendOtpWithoutSmtpConfigThrowsServiceUnavailable() {
        EmailVerificationService unconfigured = new EmailVerificationService(
                redisTemplate, mailSender, "", "", "", 600L, 60L, 5
        );
        ApiException ex = assertThrows(ApiException.class, () -> unconfigured.sendOtp("a@b.com", "A"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex.getStatus());
        verifyNoInteractions(mailSender);
    }

    @Test
    void sendOtpDuringCooldownThrowsTooManyRequests() {
        when(redisTemplate.hasKey("aegis:email-otp:cooldown:a@b.com")).thenReturn(true);
        ApiException ex = assertThrows(ApiException.class, () -> service.sendOtp("a@b.com", "A"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatus());
        verifyNoInteractions(mailSender);
    }

    @Test
    void sendOtpMailFailureCleansUpRedisKeys() {
        when(redisTemplate.hasKey("aegis:email-otp:cooldown:a@b.com")).thenReturn(false);
        doThrow(new MailSendException("SMTP auth failed")).when(mailSender).send(any(MimeMessage.class));

        ApiException ex = assertThrows(ApiException.class, () -> service.sendOtp("a@b.com", "A"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, ex.getStatus());
        verify(redisTemplate).delete("aegis:email-otp:hash:a@b.com");
        verify(redisTemplate, times(2)).delete("aegis:email-otp:attempts:a@b.com");
        verify(redisTemplate).delete("aegis:email-otp:cooldown:a@b.com");
    }

    @Test
    void verifyOtpMissingOrExpiredThrowsBadRequest() {
        when(valueOps.get("aegis:email-otp:hash:a@b.com")).thenReturn(null);
        ApiException ex = assertThrows(ApiException.class, () -> service.verifyOtp("a@b.com", "000000"));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void verifyOtpFifthWrongAttemptClearsKeysAndThrowsTooManyRequests() {
        when(valueOps.get("aegis:email-otp:hash:a@b.com")).thenReturn("deadbeef");
        when(valueOps.increment("aegis:email-otp:attempts:a@b.com")).thenReturn(5L);

        ApiException ex = assertThrows(ApiException.class, () -> service.verifyOtp("a@b.com", "000000"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatus());
        verify(redisTemplate).delete("aegis:email-otp:hash:a@b.com");
        verify(redisTemplate).delete("aegis:email-otp:attempts:a@b.com");
        verify(redisTemplate).delete("aegis:email-otp:cooldown:a@b.com");
    }

    private static String extractPart(Object content, String mimePrefix) throws Exception {
        if (content instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                BodyPart part = multipart.getBodyPart(i);
                if (part.isMimeType(mimePrefix)) {
                    return String.valueOf(part.getContent());
                }
                String nested = extractPart(part.getContent(), mimePrefix);
                if (nested != null) {
                    return nested;
                }
            }
        }
        return null;
    }
}
