package com.aegischat.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.aegischat.common.exception.ApiException;
import jakarta.mail.BodyPart;
import jakarta.mail.Message;
import jakarta.mail.Multipart;
import jakarta.mail.Session;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;

@ExtendWith(MockitoExtension.class)
class PasswordResetServiceTest {

    @Mock
    private StringRedisTemplate redisTemplate;
    @Mock
    private ValueOperations<String, String> valueOps;
    @Mock
    private JavaMailSender mailSender;

    private PasswordResetService service;

    @BeforeEach
    void setUp() {
        lenient().when(redisTemplate.opsForValue()).thenReturn(valueOps);
        lenient().when(mailSender.createMimeMessage()).thenAnswer(inv -> new MimeMessage((Session) null));
        service = new PasswordResetService(
                redisTemplate,
                mailSender,
                "sender@gmail.com",
                "app-password",
                "sender@gmail.com",
                600L,
                60L,
                5
        );
    }

    @Test
    void sendResetOtpStoresSha256HashAndSkipsDuringCooldown() throws Exception {
        when(redisTemplate.hasKey("aegis:pwd-reset:cooldown:user@gmail.com")).thenReturn(false);

        service.sendResetOtp("User@Gmail.com", "Hai <script>x</script>");

        ArgumentCaptor<MimeMessage> mailCap = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(mailCap.capture());
        MimeMessage mime = mailCap.getValue();
        mime.saveChanges();
        assertEquals("user@gmail.com", ((InternetAddress) mime.getRecipients(Message.RecipientType.TO)[0]).getAddress());
        assertEquals("Mã đặt lại mật khẩu AegisChat của bạn", mime.getSubject());
        assertEquals("AegisChat", ((InternetAddress) mime.getFrom()[0]).getPersonal());

        String plainText = extractPart(mime.getContent(), "text/plain");
        String htmlBody = extractPart(mime.getContent(), "text/html");
        assertNotNull(plainText);
        assertNotNull(htmlBody);
        assertFalse(plainText.contains(";"), "Plain text must not contain semicolons");
        assertFalse(plainText.contains("—"), "Plain text must not contain em-dashes");
        assertTrue(htmlBody.contains("#2563EB"));
        assertTrue(htmlBody.contains("#EFF6FF"));
        assertFalse(htmlBody.contains("<script>"));
        assertTrue(htmlBody.contains("&lt;script&gt;"));

        verify(valueOps).set(eq("aegis:pwd-reset:hash:user@gmail.com"), argThat(h -> h.length() == 64), eq(Duration.ofSeconds(600)));

        // During cooldown: silently skipped without throwing
        when(redisTemplate.hasKey("aegis:pwd-reset:cooldown:user@gmail.com")).thenReturn(true);
        service.sendResetOtp("user@gmail.com", "Hai");
        verify(mailSender, times(1)).send(any(MimeMessage.class));
    }

    @Test
    void verifyResetOtpIssuesOneTimeTokenAndConsumeRejectsReuse() throws Exception {
        when(redisTemplate.hasKey("aegis:pwd-reset:cooldown:user@gmail.com")).thenReturn(false);
        service.sendResetOtp("user@gmail.com", "Hai");

        ArgumentCaptor<MimeMessage> mailCap = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(mailCap.capture());
        MimeMessage mime = mailCap.getValue();
        mime.saveChanges();
        String plainText = extractPart(mime.getContent(), "text/plain");
        String htmlBody = extractPart(mime.getContent(), "text/html");
        assertNotNull(plainText);
        assertNotNull(htmlBody);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d{6})").matcher(plainText);
        assertTrue(m.find());
        String otp = m.group(1);
        assertTrue(htmlBody.contains(otp));

        ArgumentCaptor<String> hashCap = ArgumentCaptor.forClass(String.class);
        verify(valueOps).set(eq("aegis:pwd-reset:hash:user@gmail.com"), hashCap.capture(), eq(Duration.ofSeconds(600)));
        String storedHash = hashCap.getValue();

        when(valueOps.get("aegis:pwd-reset:hash:user@gmail.com")).thenReturn(storedHash);
        when(valueOps.increment("aegis:pwd-reset:attempts:user@gmail.com")).thenReturn(1L);

        String resetToken = service.verifyResetOtp("user@gmail.com", otp);
        assertNotNull(resetToken);
        assertTrue(resetToken.length() >= 32);

        ArgumentCaptor<String> tokenKeyCap = ArgumentCaptor.forClass(String.class);
        verify(valueOps).set(tokenKeyCap.capture(), eq("user@gmail.com"), eq(Duration.ofSeconds(300)));
        String tokenKey = tokenKeyCap.getValue();

        // First consume succeeds and deletes token
        when(valueOps.get(tokenKey)).thenReturn("user@gmail.com");
        service.consumeResetToken("user@gmail.com", resetToken);
        verify(redisTemplate).delete(tokenKey);

        // Wrong email rejected
        when(valueOps.get(tokenKey)).thenReturn("other@gmail.com");
        ApiException ex = assertThrows(ApiException.class, () -> service.consumeResetToken("user@gmail.com", resetToken));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void verifyResetOtpLocksOutAfterMaxAttempts() {
        when(valueOps.get("aegis:pwd-reset:hash:user@gmail.com")).thenReturn("0".repeat(64));
        when(valueOps.increment("aegis:pwd-reset:attempts:user@gmail.com")).thenReturn(5L);

        ApiException ex = assertThrows(ApiException.class, () -> service.verifyResetOtp("user@gmail.com", "123456"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatus());
        verify(redisTemplate).delete("aegis:pwd-reset:hash:user@gmail.com");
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
