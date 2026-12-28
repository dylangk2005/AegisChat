package com.aegischat.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.aegischat.common.dto.AuthDtos.AuthResponse;
import com.aegischat.common.dto.AuthDtos.LoginRequest;
import com.aegischat.common.dto.AuthDtos.RegisterRequest;
import com.aegischat.common.dto.AuthDtos.RegisterResponse;
import com.aegischat.common.dto.AuthDtos.VerifyEmailRequest;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountStatus;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.PersonalShield;
import com.aegischat.common.enums.Role;
import com.aegischat.common.exception.ApiException;
import com.aegischat.config.JwtTokenProvider;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import tools.jackson.databind.ObjectMapper;

@ExtendWith(MockitoExtension.class)
class AuthServiceAgeTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private EmailVerificationService emailVerificationService;

    private JwtTokenProvider jwtTokenProvider;
    private Clock fixedClock;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        fixedClock = Clock.fixed(Instant.parse("2026-06-15T10:00:00Z"), ZoneOffset.UTC);
        jwtTokenProvider = new JwtTokenProvider(
                "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
                900L,
                604800L,
                new ObjectMapper()
        );
        authService = new AuthService(
                userRepository, passwordEncoder, jwtTokenProvider, emailVerificationService, fixedClock
        );
    }

    @Test
    void registerUnder18SetsMinorAndLockedStrictAndSendsOtp() {
        when(userRepository.findByUsername("teen_user")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("teen@aegischat.local")).thenReturn(Optional.empty());
        when(passwordEncoder.encode("Secret@123")).thenReturn("$2a$10$hash");
        when(emailVerificationService.getOtpTtlSeconds()).thenReturn(600L);
        when(emailVerificationService.getResendCooldownSeconds()).thenReturn(60L);
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> {
            UserEntity u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            return u;
        });

        RegisterResponse res = authService.register(new RegisterRequest(
                "teen_user",
                "teen@aegischat.local",
                "Secret@123",
                LocalDate.of(2009, 6, 15),
                "Teen User"
        ));

        ArgumentCaptor<UserEntity> captor = ArgumentCaptor.forClass(UserEntity.class);
        verify(userRepository).save(captor.capture());
        UserEntity saved = captor.getValue();
        assertEquals(AccountType.MINOR, saved.getAccountType());
        assertEquals(PersonalShield.LOCKED_STRICT, saved.getPersonalShield());
        assertEquals(100, saved.getTrustScore());
        assertFalse(saved.isEmailVerified());
        assertTrue(res.verificationRequired());
        assertEquals("teen@aegischat.local", res.email());
        verify(emailVerificationService).sendOtp("teen@aegischat.local", "Teen User");
    }

    @Test
    void register18OrOlderSetsAdultAndSafeByDefaultOnAndSendsOtp() {
        when(userRepository.findByUsername("adult_user")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("adult@aegischat.local")).thenReturn(Optional.empty());
        when(passwordEncoder.encode("Secret@123")).thenReturn("$2a$10$hash");
        when(emailVerificationService.getOtpTtlSeconds()).thenReturn(600L);
        when(emailVerificationService.getResendCooldownSeconds()).thenReturn(60L);
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> {
            UserEntity u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            return u;
        });

        RegisterResponse res = authService.register(new RegisterRequest(
                "adult_user",
                "adult@aegischat.local",
                "Secret@123",
                LocalDate.of(2008, 6, 15),
                "Adult User"
        ));

        ArgumentCaptor<UserEntity> captor = ArgumentCaptor.forClass(UserEntity.class);
        verify(userRepository).save(captor.capture());
        assertEquals(AccountType.ADULT, captor.getValue().getAccountType());
        assertEquals(PersonalShield.ON, captor.getValue().getPersonalShield());
        assertFalse(captor.getValue().isEmailVerified());
        assertTrue(res.verificationRequired());
        verify(emailVerificationService).sendOtp("adult@aegischat.local", "Adult User");
    }

    @Test
    void loginUnverifiedEmailThrowsForbidden() {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setUsername("pending_user");
        user.setEmail("pending@aegischat.local");
        user.setEmailVerified(false);
        user.setPasswordHash("$2a$10$hash");
        user.setAccountStatus(AccountStatus.GOOD);

        when(userRepository.findByUsernameOrEmail("pending_user")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("Aegis@2026", "$2a$10$hash")).thenReturn(true);

        ApiException ex = assertThrows(
                ApiException.class,
                () -> authService.login(new LoginRequest("pending_user", "Aegis@2026"))
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        assertEquals(com.aegischat.common.exception.ErrorCode.AUTH_EMAIL_NOT_VERIFIED, ex.getErrorCode());
        assertEquals("pending@aegischat.local", ex.getDetails().get("email"));
    }

    @Test
    void verifyEmailActivatesAccountAndIssuesTokens() {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setUsername("new_user");
        user.setDisplayName("New User");
        user.setEmail("new@aegischat.local");
        user.setEmailVerified(false);
        user.setAccountType(AccountType.ADULT);
        user.setPersonalShield(PersonalShield.ON);
        user.setRole(Role.USER);
        user.setTrustScore(100);
        user.setAccountStatus(AccountStatus.GOOD);

        when(userRepository.findByEmail("new@aegischat.local")).thenReturn(Optional.of(user));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse res = authService.verifyEmail(new VerifyEmailRequest("new@aegischat.local", "123456"));

        verify(emailVerificationService).verifyOtp("new@aegischat.local", "123456");
        assertTrue(user.isEmailVerified());
        assertTrue(res.userProfile().emailVerified());
        assertNotNull(res.accessToken());
        assertNotNull(res.refreshToken());
    }

    @Test
    void verifyEmailAlreadyVerifiedThrowsConflict() {
        UserEntity user = new UserEntity();
        user.setEmail("done@aegischat.local");
        user.setEmailVerified(true);
        when(userRepository.findByEmail("done@aegischat.local")).thenReturn(Optional.of(user));

        ApiException ex = assertThrows(
                ApiException.class,
                () -> authService.verifyEmail(new VerifyEmailRequest("done@aegischat.local", "123456"))
        );
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        verifyNoInteractions(emailVerificationService);
    }

    @Test
    void loginUpgradesMinorTurning18ToAdultAndPreservesTrustScore() {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setUsername("turning_18");
        user.setDisplayName("Turning 18");
        user.setEmail("turn18@aegischat.local");
        user.setEmailVerified(true);
        user.setPasswordHash("$2a$10$hash");
        user.setDateOfBirth(LocalDate.of(2008, 6, 15));
        user.setAccountType(AccountType.MINOR);
        user.setPersonalShield(PersonalShield.LOCKED_STRICT);
        user.setRole(Role.USER);
        user.setTrustScore(72);
        user.setAccountStatus(AccountStatus.GOOD);

        when(userRepository.findByUsernameOrEmail("turning_18")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("Aegis@2026", "$2a$10$hash")).thenReturn(true);
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse res = authService.login(new LoginRequest("turning_18", "Aegis@2026"));

        assertEquals(AccountType.ADULT, res.userProfile().accountType());
        assertEquals(PersonalShield.ON, res.userProfile().personalShield());
        assertEquals(72, res.userProfile().trustScore());
    }

    @Test
    void updateShieldForMinorThrowsForbidden() {
        UUID minorId = UUID.randomUUID();
        UserEntity minor = new UserEntity();
        minor.setId(minorId);
        minor.setAccountType(AccountType.MINOR);
        minor.setPersonalShield(PersonalShield.LOCKED_STRICT);
        when(userRepository.findById(minorId)).thenReturn(Optional.of(minor));

        ApiException ex = assertThrows(
                ApiException.class,
                () -> authService.updateShield(minorId, PersonalShield.OFF)
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void updateProfileTrimsAndSavesValidDisplayName() {
        UUID userId = UUID.randomUUID();
        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setUsername("hai");
        user.setEmail("hai@aegischat.local");
        user.setDateOfBirth(LocalDate.of(2004, 3, 10));
        user.setDisplayName("Old Name");
        user.setAccountType(AccountType.ADULT);
        user.setRole(Role.USER);
        user.setPersonalShield(PersonalShield.ON);
        user.setAccountStatus(AccountStatus.GOOD);

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        var dto = authService.updateProfile(userId, "  Nguyễn Hải  ");

        assertEquals("Nguyễn Hải", dto.displayName());
        assertEquals("hai@aegischat.local", dto.email());
        assertEquals(LocalDate.of(2004, 3, 10), dto.dateOfBirth());
    }

    @Test
    void updateProfileRejectsTooShortOrHtmlDisplayName() {
        UUID userId = UUID.randomUUID();
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> authService.updateProfile(userId, " A ")).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> authService.updateProfile(userId, "<script>x</script>")).getStatus());
        verifyNoInteractions(userRepository);
    }

    @Test
    void changePasswordValidatesCurrentAndEncodesNewPassword() {
        UUID userId = UUID.randomUUID();
        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setUsername("hai");
        user.setRole(Role.USER);
        user.setAccountType(AccountType.ADULT);
        user.setPersonalShield(PersonalShield.ON);
        user.setAccountStatus(AccountStatus.GOOD);
        user.setPasswordHash("old_hash");
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(passwordEncoder.matches("Wrong@123", "old_hash")).thenReturn(false);
        when(passwordEncoder.matches("Old@1234", "old_hash")).thenReturn(true);
        when(passwordEncoder.matches("New@12345", "old_hash")).thenReturn(false);
        when(passwordEncoder.encode("New@12345")).thenReturn("new_hash");

        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> authService.changePassword(userId, "Wrong@123", "New@12345")).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> authService.changePassword(userId, "Old@1234", "Old@1234")).getStatus());

        AuthResponse rotated = authService.changePassword(userId, "Old@1234", "New@12345", true);
        assertEquals("new_hash", user.getPasswordHash());
        assertNotNull(user.getPasswordChangedAt());
        assertTrue(jwtTokenProvider.parseAndVerify(rotated.refreshToken()).rememberMe());
        verify(userRepository).save(user);
    }

    @Test
    void loginSetsRememberMeClaimOnRefreshToken() {
        UUID userId = UUID.randomUUID();
        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setUsername("hai");
        user.setEmail("hai@aegischat.local");
        user.setEmailVerified(true);
        user.setPasswordHash("hashed");
        user.setDateOfBirth(LocalDate.of(2000, 1, 1));
        user.setAccountType(AccountType.ADULT);
        user.setRole(Role.USER);
        user.setPersonalShield(PersonalShield.ON);
        user.setAccountStatus(AccountStatus.GOOD);
        user.setActive(true);

        when(userRepository.findByUsernameOrEmail("hai")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("Aegis@2026", "hashed")).thenReturn(true);
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse remembered = authService.login(new LoginRequest("hai", "Aegis@2026", true));
        AuthResponse sessionOnly = authService.login(new LoginRequest("hai", "Aegis@2026", false));

        assertTrue(jwtTokenProvider.parseAndVerify(remembered.refreshToken()).rememberMe());
        assertFalse(jwtTokenProvider.parseAndVerify(sessionOnly.refreshToken()).rememberMe());
    }

    @Test
    void forgotPasswordReturnsNeutralMessageAndResetsWithRevocation() {
        PasswordResetService resetService = mock(PasswordResetService.class);
        TokenRevocationService revocationService = mock(TokenRevocationService.class);
        when(resetService.getOtpTtlSeconds()).thenReturn(600L);
        when(resetService.getResendCooldownSeconds()).thenReturn(60L);
        AuthService fullAuth = new AuthService(
                userRepository, passwordEncoder, jwtTokenProvider,
                emailVerificationService, resetService, revocationService, fixedClock
        );

        // Missing email still returns 200 neutral message and does not send OTP
        when(userRepository.findByEmail("missing@example.com")).thenReturn(Optional.empty());
        var missingRes = fullAuth.forgotPassword(new com.aegischat.common.dto.AuthDtos.ForgotPasswordRequest("missing@example.com"));
        assertEquals(AuthService.NEUTRAL_FORGOT_MSG, missingRes.message());
        verify(resetService, never()).sendResetOtp(any(), any());

        // Existing user receives reset OTP
        UUID userId = UUID.randomUUID();
        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setUsername("hai");
        user.setDisplayName("Hai");
        user.setEmail("hai@example.com");
        user.setEmailVerified(false);
        user.setPasswordHash("old_hash");
        user.setAccountType(AccountType.ADULT);
        user.setRole(Role.USER);
        user.setAccountStatus(AccountStatus.GOOD);
        user.setActive(true);
        when(userRepository.findByEmail("hai@example.com")).thenReturn(Optional.of(user));

        var okRes = fullAuth.forgotPassword(new com.aegischat.common.dto.AuthDtos.ForgotPasswordRequest("hai@example.com"));
        assertEquals(AuthService.NEUTRAL_FORGOT_MSG, okRes.message());
        verify(resetService).sendResetOtp("hai@example.com", "Hai");

        // Reset password updates hash, marks emailVerified, sets passwordChangedAt and revokes old sessions
        when(passwordEncoder.matches("NewPass@123", "old_hash")).thenReturn(false);
        when(passwordEncoder.encode("NewPass@123")).thenReturn("new_hash");
        fullAuth.resetPassword(new com.aegischat.common.dto.AuthDtos.ResetPasswordRequest(
                "hai@example.com", "tok-123", "NewPass@123"
        ));
        verify(resetService).consumeResetToken("hai@example.com", "tok-123");
        assertEquals("new_hash", user.getPasswordHash());
        assertTrue(user.isEmailVerified());
        assertNotNull(user.getPasswordChangedAt());
        verify(revocationService).markPasswordChanged(eq(userId), any(Instant.class));

        // Old refresh token issued before passwordChangedAt must be rejected with 401
        String oldRefresh = jwtTokenProvider.generateRefreshToken(userId, "hai", Role.USER, true);
        user.setPasswordChangedAt(Instant.now().plusSeconds(5));
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        ApiException ex = assertThrows(ApiException.class, () -> fullAuth.refreshWithRememberState(oldRefresh));
        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
    }

    @Test
    void passwordPolicyRejectsWeakPasswordsOnRegisterResetAndChange() {
        assertFalse(PasswordPolicy.isValid("Ab1!"));
        assertFalse(PasswordPolicy.isValid("abcdef1!"));
        assertFalse(PasswordPolicy.isValid("Abcdefg!"));
        assertFalse(PasswordPolicy.isValid("Abcdefg1"));
        assertFalse(PasswordPolicy.isValid("Abcdef 1"));
        assertTrue(PasswordPolicy.isValid("Secret@123"));
        assertTrue(PasswordPolicy.isValid("MậtKhẩu#9"));

        ApiException regEx = assertThrows(ApiException.class, () -> authService.register(new RegisterRequest(
                "weak_user",
                "weak@aegischat.local",
                "weakpass1",
                LocalDate.of(2000, 1, 1),
                "Weak User"
        )));
        assertEquals(HttpStatus.BAD_REQUEST, regEx.getStatus());
        assertEquals(com.aegischat.common.exception.ErrorCode.REQ_VALIDATION_FAILED, regEx.getErrorCode());
        verifyNoInteractions(userRepository);

        UUID userId = UUID.randomUUID();
        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setPasswordHash("old_hash");
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("Old@1234", "old_hash")).thenReturn(true);

        ApiException changeEx = assertThrows(
                ApiException.class,
                () -> authService.changePassword(userId, "Old@1234", "weakpass1")
        );
        assertEquals(HttpStatus.BAD_REQUEST, changeEx.getStatus());
        assertEquals(com.aegischat.common.exception.ErrorCode.REQ_VALIDATION_FAILED, changeEx.getErrorCode());

        PasswordResetService resetService = mock(PasswordResetService.class);
        TokenRevocationService revocationService = mock(TokenRevocationService.class);
        AuthService fullAuth = new AuthService(
                userRepository, passwordEncoder, jwtTokenProvider,
                emailVerificationService, resetService, revocationService, fixedClock
        );
        ApiException resetEx = assertThrows(
                ApiException.class,
                () -> fullAuth.resetPassword(new com.aegischat.common.dto.AuthDtos.ResetPasswordRequest(
                        "hai@example.com", "tok-123", "weakpass1"
                ))
        );
        assertEquals(HttpStatus.BAD_REQUEST, resetEx.getStatus());
        assertEquals(com.aegischat.common.exception.ErrorCode.REQ_VALIDATION_FAILED, resetEx.getErrorCode());
        verify(resetService, never()).consumeResetToken(any(), any());
    }
}
