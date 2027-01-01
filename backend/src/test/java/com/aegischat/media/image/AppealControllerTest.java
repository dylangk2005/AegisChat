package com.aegischat.media.image;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.aegischat.admin.ModerationTicketRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.entity.ModerationTicketEntity;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.Role;
import com.aegischat.common.enums.TicketStatus;
import com.aegischat.common.enums.TicketType;
import com.aegischat.common.exception.GlobalExceptionHandler;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.RoomService;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

@ExtendWith(MockitoExtension.class)
class AppealControllerTest {

    @Mock
    private ChatMessageRepository chatMessageRepository;
    @Mock
    private ModerationTicketRepository ticketRepository;
    @Mock
    private RoomService roomService;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private JwtClaims currentClaims;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        AppealController controller = new AppealController(
                chatMessageRepository,
                ticketRepository,
                roomService,
                messagingTemplate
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

    private ChatMessageDocument sampleMessage(String msgId, UUID roomId, UUID senderId) {
        ChatMessageDocument doc = new ChatMessageDocument();
        doc.setId(msgId);
        doc.setRoomId(roomId.toString());
        doc.setSenderId(senderId.toString());
        doc.setMessageType(MessageType.IMAGE);
        doc.setAiMetadata(Map.of("predicted_class", "Blood_Gore"));
        return doc;
    }

    @Test
    void submitAppealCreatesPendingTicketAndBroadcastsToAdminTopic() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        UUID ticketId = UUID.randomUUID();
        currentClaims = new JwtClaims(userId, "hai", Role.USER, "access");

        when(chatMessageRepository.findById("msg-1"))
                .thenReturn(Optional.of(sampleMessage("msg-1", roomId, userId)));
        when(ticketRepository.findByMongoMessageIdAndTicketType("msg-1", TicketType.FALSE_POSITIVE_APPEAL))
                .thenReturn(Optional.empty());
        when(ticketRepository.save(any(ModerationTicketEntity.class))).thenAnswer(inv -> {
            ModerationTicketEntity saved = inv.getArgument(0);
            saved.setId(ticketId);
            return saved;
        });

        mockMvc.perform(post("/api/v1/messages/msg-1/appeal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ticketType\":\"FALSE_POSITIVE_APPEAL\",\"reason\":\"Day la anh dua hau\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.ticketId").value(ticketId.toString()))
                .andExpect(jsonPath("$.status").value(TicketStatus.PENDING.name()));

        verify(roomService).assertRoomMember(roomId, userId);
        verify(ticketRepository).save(any(ModerationTicketEntity.class));
        verify(messagingTemplate).convertAndSend(eq("/topic/admin.tickets"), any(Object.class));
    }

    @Test
    void submitAppealReturnsConflictWhenDuplicateTicketExists() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();
        currentClaims = new JwtClaims(userId, "hai", Role.USER, "access");

        when(chatMessageRepository.findById("msg-dup"))
                .thenReturn(Optional.of(sampleMessage("msg-dup", roomId, userId)));
        when(ticketRepository.findByMongoMessageIdAndTicketType("msg-dup", TicketType.FALSE_POSITIVE_APPEAL))
                .thenReturn(Optional.of(new ModerationTicketEntity()));

        mockMvc.perform(post("/api/v1/messages/msg-dup/appeal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ticketType\":\"FALSE_POSITIVE_APPEAL\",\"reason\":\"Trung phieu\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    void submitAppealReturnsNotFoundWhenMessageMissing() throws Exception {
        UUID userId = UUID.randomUUID();
        currentClaims = new JwtClaims(userId, "hai", Role.USER, "access");

        when(chatMessageRepository.findById("msg-missing")).thenReturn(Optional.empty());

        mockMvc.perform(post("/api/v1/messages/msg-missing/appeal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ticketType\":\"FALSE_POSITIVE_APPEAL\",\"reason\":\"Khong ton tai\"}"))
                .andExpect(status().isNotFound());
    }
}
