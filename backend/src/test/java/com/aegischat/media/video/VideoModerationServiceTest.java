package com.aegischat.media.video;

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
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.RoomService;
import io.minio.MinioClient;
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
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.ObjectMapper;

@ExtendWith(MockitoExtension.class)
class VideoModerationServiceTest {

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

    private VideoModerationService service;

    @BeforeEach
    void setUp() {
        service = new VideoModerationService(
                roomService,
                userRepository,
                chatMessageRepository,
                modelVersionRepository,
                aiGlobalConfigRepository,
                minioClient,
                rabbitTemplate,
                messagingTemplate,
                new ObjectMapper(),
                "raw-media",
                60
        ) {
            @Override
            protected void validateDurationIfFfprobePresent(byte[] bytes, String ext) {
                // Keep unit tests independent of host ffprobe binary.
            }
        };
    }

    @Test
    void uploadRejectedWithForbiddenWhenTrustScoreBelow20() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity restricted = new UserEntity();
        restricted.setId(userId);
        restricted.setTrustScore(15);

        when(userRepository.findById(userId)).thenReturn(Optional.of(restricted));

        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", new byte[]{1, 2, 3});
        ApiException ex = assertThrows(ApiException.class, () -> service.uploadVideo(userId, roomId, file));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void uploadRejectedWithBadRequestWhenMimeTypeNotVideo() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity okUser = new UserEntity();
        okUser.setId(userId);
        okUser.setTrustScore(85);

        when(userRepository.findById(userId)).thenReturn(Optional.of(okUser));

        MockMultipartFile file = new MockMultipartFile("file", "photo.jpg", "image/jpeg", new byte[]{1, 2, 3});
        ApiException ex = assertThrows(ApiException.class, () -> service.uploadVideo(userId, roomId, file));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void uploadRejectedWithBadRequestWhenExceeding50Mb() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity okUser = new UserEntity();
        okUser.setId(userId);
        okUser.setTrustScore(85);

        when(userRepository.findById(userId)).thenReturn(Optional.of(okUser));

        MultipartFile oversized = mock(MultipartFile.class);
        when(oversized.isEmpty()).thenReturn(false);
        when(oversized.getSize()).thenReturn(50L * 1024 * 1024 + 1);

        ApiException ex = assertThrows(ApiException.class, () -> service.uploadVideo(userId, roomId, oversized));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void uploadSuppressesPendingStompAndQueuesVideoWhenTrustBelow50() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity monitored = new UserEntity();
        monitored.setId(userId);
        monitored.setTrustScore(40);

        when(userRepository.findById(userId)).thenReturn(Optional.of(monitored));
        when(chatMessageRepository.save(any(ChatMessageDocument.class))).thenAnswer(inv -> inv.getArgument(0));
        when(modelVersionRepository.findByIsActiveTrue()).thenReturn(Optional.empty());
        when(aiGlobalConfigRepository.findAll()).thenReturn(List.of());

        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", new byte[]{10, 20, 30});
        var result = service.uploadVideo(userId, roomId, file);

        assertEquals("PENDING", result.get("moderationStatus"));
        verifyNoInteractions(messagingTemplate);
        verify(rabbitTemplate).send(eq("aegis.mod.exchange"), eq("mod.video"), any(Message.class));
    }

    @Test
    void uploadBroadcastsPendingEventAndQueuesVideoWhenTrustAtLeast50() {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UserEntity trusted = new UserEntity();
        trusted.setId(userId);
        trusted.setTrustScore(90);

        when(userRepository.findById(userId)).thenReturn(Optional.of(trusted));
        when(chatMessageRepository.save(any(ChatMessageDocument.class))).thenAnswer(inv -> inv.getArgument(0));
        when(modelVersionRepository.findByIsActiveTrue()).thenReturn(Optional.empty());
        when(aiGlobalConfigRepository.findAll()).thenReturn(List.of());

        MockMultipartFile file = new MockMultipartFile("file", "clip.webm", "video/webm", new byte[]{10, 20, 30});
        var result = service.uploadVideo(userId, roomId, file);

        assertEquals("PENDING", result.get("moderationStatus"));
        verify(messagingTemplate).convertAndSend(eq("/topic/room." + roomId), any(Object.class));
        verify(rabbitTemplate).send(eq("aegis.mod.exchange"), eq("mod.video"), any(Message.class));
    }
}
