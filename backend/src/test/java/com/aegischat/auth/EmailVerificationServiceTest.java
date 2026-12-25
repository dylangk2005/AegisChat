package com.aegischat.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.aegischat.common.exception.ApiException;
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
import org.springframework.mail.SimpleMailMessage;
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
    void sendAndVerifyOtpSucceedsAndClearsKeys() {
        String email = "User@Gmail.com";
        when(redisTemplate.hasKey("aegis:email-otp:cooldown:user@gmail.com")).thenReturn(false);

        service.sendOtp(email, "Minh Tâm");

        ArgumentCaptor<SimpleMailMessage> mailCaptor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(mailCaptor.capture());
        String body = mailCaptor.getValue().getText();
        assertNotNull(body);
        Matcher m = Pattern.compile("\\b(\\d{6})\\b").matcher(body);
        assertTrue(m.find(), "Email body should contain a 6-digit OTP");
        String otp = m.group(1);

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
        doThrow(new MailSendException("SMTP auth failed")).when(mailSender).send(any(SimpleMailMessage.class));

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
}
