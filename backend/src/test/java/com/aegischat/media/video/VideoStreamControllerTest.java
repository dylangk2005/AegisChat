package com.aegischat.media.video;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.ModerationStatus;
import com.aegischat.common.enums.Role;
import com.aegischat.common.exception.GlobalExceptionHandler;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.RoomService;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MinioClient;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

@ExtendWith(MockitoExtension.class)
class VideoStreamControllerTest {

    @Mock
    private ChatMessageRepository chatMessageRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private RoomService roomService;
    @Mock
    private MinioClient minioClient;

    private JwtClaims currentClaims;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        VideoStreamController controller = new VideoStreamController(
                chatMessageRepository,
                userRepository,
                roomService,
                minioClient,
                "raw-media"
        );
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                    @Override
                    public boolean supportsParameter(MethodParameter parameter) {
                        return parameter.getParameterType().equals(JwtClaims.class);
                    }

                    @Override
                    public Object resolveArgument(
                            MethodParameter parameter,
                            ModelAndViewContainer mavContainer,
                            NativeWebRequest webRequest,
                            WebDataBinderFactory binderFactory
                    ) {
                        return currentClaims;
                    }
                })
                .build();
    }

    private ChatMessageDocument videoDoc(String id, UUID roomId, ModerationStatus status) {
        ChatMessageDocument doc = new ChatMessageDocument();
        doc.setId(id);
        doc.setRoomId(roomId.toString());
        doc.setMessageType(MessageType.VIDEO);
        doc.setModerationStatus(status);
        doc.setMediaPayload(Map.of("raw_object_key", "raw-media/2026/06/15/" + id + ".mp4"));
        return doc;
    }

    @Test
    void minorReceives403OnBlurredVideo() throws Exception {
        UUID minorId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        currentClaims = new JwtClaims(minorId, "kid_demo", Role.USER, "access");

        UserEntity minor = new UserEntity();
        minor.setId(minorId);
        minor.setAccountType(AccountType.MINOR);
        minor.setRole(Role.USER);

        when(chatMessageRepository.findById("vid-blurred")).thenReturn(Optional.of(videoDoc("vid-blurred", roomId, ModerationStatus.BLURRED)));
        when(userRepository.findById(minorId)).thenReturn(Optional.of(minor));

        mockMvc.perform(get("/api/v1/messages/media/vid-blurred/stream"))
                .andExpect(status().isForbidden());
    }

    @Test
    void adultReceives403OnBlockedVideo() throws Exception {
        UUID adultId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        currentClaims = new JwtClaims(adultId, "hai", Role.USER, "access");

        UserEntity adult = new UserEntity();
        adult.setId(adultId);
        adult.setAccountType(AccountType.ADULT);
        adult.setRole(Role.USER);

        when(chatMessageRepository.findById("vid-blocked")).thenReturn(Optional.of(videoDoc("vid-blocked", roomId, ModerationStatus.BLOCKED)));
        when(userRepository.findById(adultId)).thenReturn(Optional.of(adult));

        mockMvc.perform(get("/api/v1/messages/media/vid-blocked/stream"))
                .andExpect(status().isForbidden());
    }

    @Test
    void roomMemberReceives302RedirectOnSafeVideo() throws Exception {
        UUID adultId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        currentClaims = new JwtClaims(adultId, "hai", Role.USER, "access");

        UserEntity adult = new UserEntity();
        adult.setId(adultId);
        adult.setAccountType(AccountType.ADULT);
        adult.setRole(Role.USER);

        when(chatMessageRepository.findById("vid-safe")).thenReturn(Optional.of(videoDoc("vid-safe", roomId, ModerationStatus.SAFE)));
        when(userRepository.findById(adultId)).thenReturn(Optional.of(adult));
        when(minioClient.getPresignedObjectUrl(any(GetPresignedObjectUrlArgs.class)))
                .thenReturn("http://localhost:19000/raw-media/2026/06/15/vid-safe.mp4?sig=abc");

        mockMvc.perform(get("/api/v1/messages/media/vid-safe/stream"))
                .andExpect(status().isFound())
                .andExpect(header().string("Location", "http://localhost:19000/raw-media/2026/06/15/vid-safe.mp4?sig=abc"));
    }
}
