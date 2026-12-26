package com.aegischat.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.aegischat.common.dto.AuthDtos.UserProfileDto;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountStatus;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.PersonalShield;
import com.aegischat.common.enums.Role;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.mapper.UserMapper;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class AvatarServiceTest {

    private static final byte[] VALID_JPEG = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0x00, 0x10};

    private UserRepository userRepository;
    private UserMapper userMapper;
    private MinioClient minioClient;
    private MockRestServiceServer mockServer;
    private AvatarService avatarService;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        userMapper = mock(UserMapper.class);
        minioClient = mock(MinioClient.class);

        RestClient.Builder builder = RestClient.builder().baseUrl("http://localhost:8090");
        mockServer = MockRestServiceServer.bindTo(builder).build();
        avatarService = new AvatarService(userRepository, userMapper, minioClient, "raw-media", builder.build(), "secret-key");
    }

    @Test
    void uploadAvatar_invalidMagicBytes_throwsBadRequest() {
        MockMultipartFile fake = new MockMultipartFile(
                "file", "fake.jpg", "image/jpeg", "hello world".getBytes(StandardCharsets.UTF_8));

        assertThatThrownBy(() -> avatarService.uploadAvatar(UUID.randomUUID(), fake))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        verify(userRepository, never()).save(any());
    }

    @Test
    void uploadAvatar_exceedsLimit_throwsBadRequest() {
        byte[] oversized = new byte[5 * 1024 * 1024 + 10];
        oversized[0] = (byte) 0xFF;
        oversized[1] = (byte) 0xD8;
        oversized[2] = (byte) 0xFF;
        MockMultipartFile big = new MockMultipartFile("file", "big.jpg", "image/jpeg", oversized);

        assertThatThrownBy(() -> avatarService.uploadAvatar(UUID.randomUUID(), big))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void uploadAvatar_aiFlagsBlurred_throwsUnprocessableAndSkipsSave() throws Exception {
        UUID userId = UUID.randomUUID();
        mockServer.expect(requestTo("http://localhost:8090/internal/v1/moderate/image"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Api-Key", "secret-key"))
                .andRespond(withSuccess("{\"action\":\"BLURRED\",\"predictedClass\":\"Blood_Gore\"}", MediaType.APPLICATION_JSON));

        MockMultipartFile file = new MockMultipartFile("file", "bad.jpg", "image/jpeg", VALID_JPEG);
        assertThatThrownBy(() -> avatarService.uploadAvatar(userId, file))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);

        verify(minioClient, never()).putObject(any(PutObjectArgs.class));
        verify(userRepository, never()).save(any());
        mockServer.verify();
    }

    @Test
    void uploadAvatar_aiReturnsSafe_uploadsToMinioAndUpdatesUser() throws Exception {
        UUID userId = UUID.randomUUID();
        UserEntity user = UserEntity.builder()
                .id(userId)
                .username("hai")
                .displayName("Phạm Đình Hải")
                .email("hai@aegischat.local")
                .dateOfBirth(LocalDate.of(2004, 3, 10))
                .accountType(AccountType.ADULT)
                .role(Role.USER)
                .personalShield(PersonalShield.ON)
                .trustScore(96)
                .accountStatus(AccountStatus.GOOD)
                .build();

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userMapper.toProfileDto(any(UserEntity.class))).thenAnswer(inv -> {
            UserEntity u = inv.getArgument(0);
            return new UserProfileDto(
                    u.getId(), u.getUsername(), u.getDisplayName(), u.getEmail(), u.getDateOfBirth(),
                    u.getAvatarObjectKey(), u.getAccountType(), u.getRole(), u.getPersonalShield(),
                    u.isAllowStrangerMessages(), u.getTrustScore(), u.getAccountStatus(),
                    u.getBannedUntil(), u.getMediaRestrictedUntil(), u.isEmailVerified()
            );
        });

        mockServer.expect(requestTo("http://localhost:8090/internal/v1/moderate/image"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Api-Key", "secret-key"))
                .andRespond(withSuccess("{\"action\":\"SAFE\",\"predictedClass\":\"Safe\"}", MediaType.APPLICATION_JSON));

        MockMultipartFile file = new MockMultipartFile("file", "cake.jpg", "image/jpeg", VALID_JPEG);
        UserProfileDto result = avatarService.uploadAvatar(userId, file);

        assertThat(result.avatarObjectKey()).startsWith("raw-media/avatars/" + userId + "/").endsWith(".jpg");
        verify(minioClient).putObject(any(PutObjectArgs.class));
        verify(userRepository).save(user);
        mockServer.verify();
    }
}
