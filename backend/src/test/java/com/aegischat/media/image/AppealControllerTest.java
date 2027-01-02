package com.aegischat.media.image;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.aegischat.admin.ModerationTicketRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.entity.ModerationTicketEntity;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.Role;
import com.aegischat.common.enums.TicketStatus;
import com.aegischat.common.enums.TicketType;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.RoomService;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;

@ExtendWith(MockitoExtension.class)
class AppealControllerTest {

    private static final String IMAGE_MESSAGE_ID = "image-message";
    private static final String VIDEO_MESSAGE_ID = "video-message";

    @Mock
    private ChatMessageRepository chatMessageRepository;
    @Mock
    private ModerationTicketRepository ticketRepository;
    @Mock
    private RoomService roomService;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private AppealController controller;
    private UUID userId;
    private UUID roomId;
    private JwtClaims claims;

    @BeforeEach
    void setUp() {
        controller = new AppealController(chatMessageRepository, ticketRepository, roomService, messagingTemplate);
        userId = UUID.randomUUID();
        roomId = UUID.randomUUID();
        claims = new JwtClaims(userId, "tam", Role.USER, "access");
    }

    @Test
    void createsUserAppealsForImageAndVideo() {
        when(chatMessageRepository.findById(IMAGE_MESSAGE_ID))
                .thenReturn(Optional.of(message(IMAGE_MESSAGE_ID, MessageType.IMAGE)));
        when(chatMessageRepository.findById(VIDEO_MESSAGE_ID))
                .thenReturn(Optional.of(message(VIDEO_MESSAGE_ID, MessageType.VIDEO)));
        when(ticketRepository.findByMongoMessageIdAndTicketType(IMAGE_MESSAGE_ID, TicketType.FALSE_POSITIVE_APPEAL))
                .thenReturn(Optional.empty());
        when(ticketRepository.findByMongoMessageIdAndTicketType(VIDEO_MESSAGE_ID, TicketType.FALSE_NEGATIVE_REPORT))
                .thenReturn(Optional.empty());
        when(ticketRepository.save(any(ModerationTicketEntity.class))).thenAnswer(invocation -> {
            ModerationTicketEntity ticket = invocation.getArgument(0);
            ticket.setId(UUID.randomUUID());
            return ticket;
        });

        ResponseEntity<Map<String, Object>> imageResponse = controller.submitAppeal(
                claims,
                IMAGE_MESSAGE_ID,
                new AppealController.AppealRequest(TicketType.FALSE_POSITIVE_APPEAL, "Ảnh bị chặn nhầm.")
        );
        ResponseEntity<Map<String, Object>> videoResponse = controller.submitAppeal(
                claims,
                VIDEO_MESSAGE_ID,
                new AppealController.AppealRequest(TicketType.FALSE_NEGATIVE_REPORT, "Video có nội dung vi phạm.")
        );

        assertEquals(HttpStatus.CREATED, imageResponse.getStatusCode());
        assertEquals(HttpStatus.CREATED, videoResponse.getStatusCode());
        assertEquals(TicketStatus.PENDING.name(), imageResponse.getBody().get("status"));
        assertEquals(TicketStatus.PENDING.name(), videoResponse.getBody().get("status"));
        ArgumentCaptor<ModerationTicketEntity> captor = ArgumentCaptor.forClass(ModerationTicketEntity.class);
        verify(ticketRepository, org.mockito.Mockito.times(2)).save(captor.capture());
        assertEquals(TicketType.FALSE_POSITIVE_APPEAL, captor.getAllValues().get(0).getTicketType());
        assertEquals("IMAGE", captor.getAllValues().get(0).getMediaType());
        assertEquals(TicketType.FALSE_NEGATIVE_REPORT, captor.getAllValues().get(1).getTicketType());
        assertEquals("VIDEO", captor.getAllValues().get(1).getMediaType());
        verify(messagingTemplate, org.mockito.Mockito.times(2))
                .convertAndSend(eq("/topic/admin.tickets"), any(Object.class));
    }

    @Test
    void rejectsSystemTicketTypes() {
        when(chatMessageRepository.findById(IMAGE_MESSAGE_ID))
                .thenReturn(Optional.of(message(IMAGE_MESSAGE_ID, MessageType.IMAGE)));

        for (TicketType systemType : new TicketType[]{
                TicketType.PREMOD_HOLD,
                TicketType.UNCERTAIN_AUTO_FLAG,
                TicketType.MINOR_BLURRED
        }) {
            ApiException ex = assertThrows(ApiException.class, () -> submit(IMAGE_MESSAGE_ID, systemType));
            assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
            assertEquals(ErrorCode.REQ_VALIDATION_FAILED, ex.getErrorCode());
        }

        verifyNoInteractions(ticketRepository, messagingTemplate);
    }

    @Test
    void rejectsTextMessages() {
        when(chatMessageRepository.findById(IMAGE_MESSAGE_ID))
                .thenReturn(Optional.of(message(IMAGE_MESSAGE_ID, MessageType.TEXT)));

        ApiException ex = assertThrows(
                ApiException.class,
                () -> submit(IMAGE_MESSAGE_ID, TicketType.FALSE_POSITIVE_APPEAL)
        );

        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        assertEquals(ErrorCode.REQ_VALIDATION_FAILED, ex.getErrorCode());
        verifyNoInteractions(ticketRepository, messagingTemplate);
    }

    @Test
    void rejectsUsersOutsideTheRoomWithForbidden() {
        when(chatMessageRepository.findById(IMAGE_MESSAGE_ID))
                .thenReturn(Optional.of(message(IMAGE_MESSAGE_ID, MessageType.IMAGE)));
        doThrow(new ApiException(ErrorCode.ROOM_NOT_MEMBER))
                .when(roomService).assertRoomMember(roomId, userId);

        ApiException ex = assertThrows(
                ApiException.class,
                () -> submit(IMAGE_MESSAGE_ID, TicketType.FALSE_POSITIVE_APPEAL)
        );

        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        verifyNoInteractions(ticketRepository, messagingTemplate);
    }

    @Test
    void rejectsDuplicateTicketOfSameTypeWithConflict() {
        when(chatMessageRepository.findById(IMAGE_MESSAGE_ID))
                .thenReturn(Optional.of(message(IMAGE_MESSAGE_ID, MessageType.IMAGE)));
        when(ticketRepository.findByMongoMessageIdAndTicketType(IMAGE_MESSAGE_ID, TicketType.FALSE_POSITIVE_APPEAL))
                .thenReturn(Optional.of(new ModerationTicketEntity()));

        ApiException ex = assertThrows(
                ApiException.class,
                () -> submit(IMAGE_MESSAGE_ID, TicketType.FALSE_POSITIVE_APPEAL)
        );

        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        assertEquals(ErrorCode.ADMIN_TICKET_DUPLICATE, ex.getErrorCode());
        verify(ticketRepository, never()).save(any(ModerationTicketEntity.class));
        verifyNoInteractions(messagingTemplate);
    }

    @Test
    void returnsNotFoundWhenMessageDoesNotExist() {
        when(chatMessageRepository.findById(IMAGE_MESSAGE_ID)).thenReturn(Optional.empty());

        ApiException ex = assertThrows(
                ApiException.class,
                () -> submit(IMAGE_MESSAGE_ID, TicketType.FALSE_POSITIVE_APPEAL)
        );

        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
        assertEquals(ErrorCode.ROOM_MESSAGE_NOT_FOUND, ex.getErrorCode());
        verifyNoInteractions(roomService, ticketRepository, messagingTemplate);
    }

    private ResponseEntity<Map<String, Object>> submit(String messageId, TicketType ticketType) {
        return controller.submitAppeal(
                claims,
                messageId,
                new AppealController.AppealRequest(ticketType, "Lý do kiểm duyệt.")
        );
    }

    private ChatMessageDocument message(String id, MessageType messageType) {
        ChatMessageDocument message = new ChatMessageDocument();
        message.setId(id);
        message.setRoomId(roomId.toString());
        message.setSenderId(UUID.randomUUID().toString());
        message.setMessageType(messageType);
        return message;
    }
}
