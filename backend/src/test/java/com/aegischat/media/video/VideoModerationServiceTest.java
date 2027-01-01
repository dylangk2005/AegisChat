package com.aegischat.media.video;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.aegischat.admin.AiGlobalConfigRepository;
import com.aegischat.admin.ModelVersionRepository;
import com.aegischat.auth.UserRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.ModerationStatus;
import com.aegischat.common.exception.ApiException;
import com.aegischat.config.RabbitMqConfig;
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.RoomService;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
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

    private final UUID userId = UUID.randomUUID();
    private final UUID roomId = UUID.randomUUID();
    private final UserEntity sender = new UserEntity();

    @BeforeEach
    void setUp() {
        sender.setId(userId);
        sender.setTrustScore(100);
        lenient().when(userRepository.findById(userId)).thenReturn(Optional.of(sender));
    }

    /** Service với kết quả ffprobe giả lập, để test chạy được trên máy chưa cài FFmpeg. */
    private VideoModerationService serviceWithProbe(String headerDuration, String packetTimes) {
        return new TestableService() {
            @Override
            protected String runFfprobe(Path video, String... options) {
                return Arrays.asList(options).contains("format=duration") ? headerDuration : packetTimes;
            }
        };
    }

    private class TestableService extends VideoModerationService {
        TestableService() {
            super(roomService, userRepository, chatMessageRepository, modelVersionRepository, aiGlobalConfigRepository,
                    minioClient, rabbitTemplate, messagingTemplate, new ObjectMapper(), "raw-media", 60);
        }
    }

    private static MockMultipartFile mp4() {
        return new MockMultipartFile("file", "clip.mp4", "video/mp4", new byte[]{1, 2, 3});
    }

    private void assertRejected(HttpStatus expected, VideoModerationService service, MultipartFile file) {
        ApiException ex = assertThrows(ApiException.class, () -> service.uploadVideo(userId, roomId, file));
        assertEquals(expected, ex.getStatus());
        verifyNoInteractions(minioClient, rabbitTemplate, messagingTemplate, chatMessageRepository);
    }

    @Test
    void rejectsSenderWithTrustScoreBelow20() {
        sender.setTrustScore(19);
        assertRejected(HttpStatus.FORBIDDEN, serviceWithProbe("5.0", ""), mp4());
    }

    @Test
    void rejectsSenderWhileMediaIsRestricted() {
        sender.setMediaRestrictedUntil(Instant.now().plusSeconds(600));
        assertRejected(HttpStatus.FORBIDDEN, serviceWithProbe("5.0", ""), mp4());
    }

    @Test
    void rejectsVideoLargerThan50Mb() {
        MultipartFile big = mock(MultipartFile.class);
        when(big.getSize()).thenReturn(50L * 1024 * 1024 + 1);
        assertRejected(HttpStatus.BAD_REQUEST, serviceWithProbe("5.0", ""), big);
    }

    @ParameterizedTest
    @ValueSource(strings = {"video/quicktime", "video/x-msvideo", "image/png"})
    void rejectsUnsupportedFormat(String mime) {
        assertRejected(HttpStatus.BAD_REQUEST, serviceWithProbe("5.0", ""),
                new MockMultipartFile("file", "clip", mime, new byte[]{1}));
    }

    @Test
    void rejectsVideoLongerThan60Seconds() {
        assertRejected(HttpStatus.BAD_REQUEST, serviceWithProbe("60.5\n", ""), mp4());
    }

    @Test
    void rejectsLongVideoWhoseHeaderHasNoDuration() {
        assertRejected(HttpStatus.BAD_REQUEST, serviceWithProbe("N/A\n", "0.000\n30.000,\n75.000\n"), mp4());
    }

    @Test
    void rejectsVideoWhenDurationCannotBeMeasured() {
        assertRejected(HttpStatus.BAD_REQUEST, serviceWithProbe("N/A\n", ""), mp4());
    }

    @Test
    void returns503InsteadOfAcceptingWhenFfprobeIsMissing() {
        VideoModerationService service = new TestableService() {
            @Override
            protected String runFfprobe(Path video, String... options) throws IOException {
                throw new IOException("Cannot run program \"ffprobe\"");
            }
        };
        assertRejected(HttpStatus.SERVICE_UNAVAILABLE, service, mp4());
    }

    @Test
    void acceptsValidVideoAndRoutesToVideoQueue() throws Exception {
        Map<String, Object> response = serviceWithProbe("60.0\n", "").uploadVideo(userId, roomId, mp4());

        assertEquals("PENDING", response.get("moderationStatus"));
        verify(minioClient).putObject(any(PutObjectArgs.class));

        ArgumentCaptor<ChatMessageDocument> doc = ArgumentCaptor.forClass(ChatMessageDocument.class);
        verify(chatMessageRepository).save(doc.capture());
        assertEquals(MessageType.VIDEO, doc.getValue().getMessageType());
        assertEquals(ModerationStatus.PENDING, doc.getValue().getModerationStatus());

        ArgumentCaptor<Message> message = ArgumentCaptor.forClass(Message.class);
        verify(rabbitTemplate).send(eq(RabbitMqConfig.MOD_EXCHANGE), eq("mod.video"), message.capture());
        String job = new String(message.getValue().getBody());
        assertTrue(job.contains("\"VIDEO\"") && job.contains((String) response.get("messageId")));
        verify(messagingTemplate).convertAndSend(eq("/topic/room." + roomId), any(Object.class));
    }

    @Test
    void acceptsShortWebmWithoutDurationHeader() {
        MockMultipartFile webm = new MockMultipartFile("file", "rec.webm", "video/webm", new byte[]{1});
        assertDoesNotThrow(() -> serviceWithProbe("N/A\n", "0.0\n12.5\n").uploadVideo(userId, roomId, webm));
        verify(rabbitTemplate).send(anyString(), eq("mod.video"), any(Message.class));
    }

    @Test
    void doesNotAnnounceVideoOfSenderUnderPremoderation() {
        sender.setTrustScore(49);
        serviceWithProbe("5.0", "").uploadVideo(userId, roomId, mp4());
        verifyNoInteractions(messagingTemplate);
        verify(rabbitTemplate).send(anyString(), eq("mod.video"), any(Message.class));
    }

    @Test
    void realFfprobeMeasuresWebmWithoutDurationHeader(@TempDir Path dir) throws Exception {
        assumeTrue(isFfmpegInstalled(), "Cần cài FFmpeg để chạy test này");
        MockMultipartFile shortWebm = new MockMultipartFile("file", "a.webm", "video/webm", liveWebm(dir, 5));
        MockMultipartFile longWebm = new MockMultipartFile("file", "b.webm", "video/webm", liveWebm(dir, 62));
        MockMultipartFile corrupt = new MockMultipartFile("file", "c.webm", "video/webm", "not a video".getBytes());

        assertRejected(HttpStatus.BAD_REQUEST, new TestableService(), longWebm);
        assertRejected(HttpStatus.BAD_REQUEST, new TestableService(), corrupt);
        assertDoesNotThrow(() -> new TestableService().uploadVideo(userId, roomId, shortWebm));
    }

    private static boolean isFfmpegInstalled() {
        try {
            return run(List.of("ffmpeg", "-version")) == 0 && run(List.of("ffprobe", "-version")) == 0;
        } catch (IOException | InterruptedException ex) {
            return false;
        }
    }

    private static byte[] liveWebm(Path dir, int seconds) throws Exception {
        Path out = dir.resolve(seconds + ".webm");
        assertEquals(0, run(List.of("ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=green:s=64x64:r=10:d=" + seconds,
                "-c:v", "libvpx", "-f", "webm", "-live", "1", out.toString())));
        return Files.readAllBytes(out);
    }

    private static int run(List<String> command) throws IOException, InterruptedException {
        return new ProcessBuilder(command)
                .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .redirectError(ProcessBuilder.Redirect.DISCARD)
                .start().waitFor();
    }
}
