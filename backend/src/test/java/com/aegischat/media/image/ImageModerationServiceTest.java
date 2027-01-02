package com.aegischat.media.image;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.aegischat.admin.AiGlobalConfigRepository;
import com.aegischat.admin.ModelVersionRepository;
import com.aegischat.auth.UserRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.RoomService;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.mock.web.MockMultipartFile;
import tools.jackson.databind.ObjectMapper;

@ExtendWith(MockitoExtension.class)
class ImageModerationServiceTest {

    @Mock
    private RoomService roomService;
    @Mock
    private UserRepository userRepository;
    @Mock
    private ChatMessageRepository chatMessageRepository;
    @Mock
    private ModelVersionRepository modelVersionRepository;
    @Mock
    private AiGlobalConfigRepository aiGlobalConfigRepository;
    @Mock
    private MinioClient minioClient;
    @Mock
    private RabbitTemplate rabbitTemplate;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private ImageModerationService service;

    @BeforeEach
    void setUp() {
        service = new ImageModerationService(
                roomService,
                userRepository,
                chatMessageRepository,
                modelVersionRepository,
                aiGlobalConfigRepository,
                minioClient,
                rabbitTemplate,
                messagingTemplate,
                new ObjectMapper(),
                "raw-media"
        );
    }

    @Test
    void uploadRejectedWithForbiddenWhenTrustScoreBelow20() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity restricted = new UserEntity();
        restricted.setId(userId);
        restricted.setTrustScore(15);

        when(userRepository.findById(userId)).thenReturn(Optional.of(restricted));

        MockMultipartFile file = new MockMultipartFile("file", "pic.jpg", "image/jpeg", jpegHeader());
        ApiException ex = assertThrows(ApiException.class, () -> service.uploadImage(userId, roomId, file));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void uploadRejectedWithBadRequestWhenExceeding10Mb() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity okUser = new UserEntity();
        okUser.setId(userId);
        okUser.setTrustScore(80);

        when(userRepository.findById(userId)).thenReturn(Optional.of(okUser));

        byte[] oversized = new byte[10 * 1024 * 1024 + 1];
        System.arraycopy(pngHeader(), 0, oversized, 0, pngHeader().length);
        MockMultipartFile file = new MockMultipartFile("file", "big.png", "image/png", oversized);

        ApiException ex = assertThrows(ApiException.class, () -> service.uploadImage(userId, roomId, file));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void uploadSuppressesPendingStompWhenTrustScoreBelow50() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity monitored = new UserEntity();
        monitored.setId(userId);
        monitored.setTrustScore(40);

        when(userRepository.findById(userId)).thenReturn(Optional.of(monitored));
        when(chatMessageRepository.save(any(ChatMessageDocument.class))).thenAnswer(inv -> inv.getArgument(0));
        when(modelVersionRepository.findByIsActiveTrue()).thenReturn(Optional.empty());
        when(aiGlobalConfigRepository.findAll()).thenReturn(List.of());

        MockMultipartFile file = new MockMultipartFile("file", "ok.jpg", "image/jpeg", jpegHeader());
        var result = service.uploadImage(userId, roomId, file);

        assertEquals("PENDING", result.get("moderationStatus"));
        verifyNoInteractions(messagingTemplate);
        verify(rabbitTemplate).send(eq("aegis.mod.exchange"), eq("mod.image"), any(Message.class));
    }

    @Test
    void uploadRejectsSpoofedJpegBeforeWritingOrPublishing() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity okUser = new UserEntity();
        okUser.setId(userId);
        okUser.setTrustScore(80);
        when(userRepository.findById(userId)).thenReturn(Optional.of(okUser));

        MockMultipartFile fakeJpeg = new MockMultipartFile(
                "file",
                "photo.jpg",
                "image/jpeg",
                pngHeader()
        );

        ApiException ex = assertThrows(ApiException.class, () -> service.uploadImage(userId, roomId, fakeJpeg));

        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertEquals(ErrorCode.MEDIA_INVALID_TYPE, ex.getErrorCode());
        verifyNoInteractions(minioClient, chatMessageRepository, rabbitTemplate);
    }

    @Test
    void uploadAcceptsJpegPngAndWebpSignatures() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity okUser = new UserEntity();
        okUser.setId(userId);
        okUser.setTrustScore(40);
        when(userRepository.findById(userId)).thenReturn(Optional.of(okUser));
        when(chatMessageRepository.save(any(ChatMessageDocument.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(modelVersionRepository.findByIsActiveTrue()).thenReturn(Optional.empty());
        when(aiGlobalConfigRepository.findAll()).thenReturn(List.of());

        List<MockMultipartFile> files = List.of(
                new MockMultipartFile("file", "photo.jpg", "image/jpeg", jpegHeader()),
                new MockMultipartFile("file", "photo.png", "image/png", pngHeader()),
                new MockMultipartFile("file", "photo.webp", "image/webp", webpHeader())
        );

        for (MockMultipartFile file : files) {
            assertEquals("PENDING", service.uploadImage(userId, roomId, file).get("moderationStatus"));
        }

        verify(minioClient, times(3)).putObject(any(PutObjectArgs.class));
        verify(chatMessageRepository, times(3)).save(any(ChatMessageDocument.class));
        verify(rabbitTemplate, times(3)).send(eq("aegis.mod.exchange"), eq("mod.image"), any(Message.class));
    }

    private static byte[] jpegHeader() {
        return new byte[]{(byte) 0xff, (byte) 0xd8, (byte) 0xff};
    }

    private static byte[] pngHeader() {
        return new byte[]{
                (byte) 0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a
        };
    }

    private static byte[] webpHeader() {
        return new byte[]{
                'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P'
        };
    }
}
