package com.aegischat.media.image;

import com.aegischat.admin.ModerationTicketRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.entity.ModerationTicketEntity;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.TicketStatus;
import com.aegischat.common.enums.TicketType;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.RoomService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * REST Controller cho phép thành viên phòng chat gửi khiếu nại nhận diện nhầm hoặc báo cáo nội dung vi phạm.
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/messages")
public class AppealController {

    private final ChatMessageRepository chatMessageRepository;
    private final ModerationTicketRepository ticketRepository;
    private final RoomService roomService;
    private final SimpMessagingTemplate messagingTemplate;

    public record AppealRequest(@NotNull TicketType ticketType, String reason) {}

    /**
     * Tạo phiếu kiểm duyệt mới trên PostgreSQL và đẩy thông báo ưu tiên lên topic {@code /topic/admin.tickets}.
     *
     * @throws ApiException 403 nếu không thuộc phòng; 409 nếu tin nhắn đã có ticket cùng loại
     */
    @PostMapping("/{msgId}/appeal")
    public ResponseEntity<Map<String, Object>> submitAppeal(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable String msgId,
            @Valid @RequestBody AppealRequest req
    ) {
        // [Bước 1] Kiểm tra tin nhắn tồn tại và người gửi yêu cầu thuộc phòng chat
        ChatMessageDocument doc = chatMessageRepository.findById(msgId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_MESSAGE_NOT_FOUND));
        UUID roomId = UUID.fromString(doc.getRoomId());
        roomService.assertRoomMember(roomId, claims.userId());

        if (req.ticketType() != TicketType.FALSE_POSITIVE_APPEAL
                && req.ticketType() != TicketType.FALSE_NEGATIVE_REPORT) {
            throw new ApiException(ErrorCode.REQ_VALIDATION_FAILED, "Chỉ được gửi khiếu nại hoặc báo cáo từ người dùng.");
        }
        if (doc.getMessageType() != MessageType.IMAGE && doc.getMessageType() != MessageType.VIDEO) {
            throw new ApiException(ErrorCode.REQ_VALIDATION_FAILED, "Chỉ có thể khiếu nại hoặc báo cáo ảnh và video.");
        }

        // [Bước 2] Chống spam tạo trùng nhiều phiếu cùng loại cho 1 tin nhắn
        if (ticketRepository.findByMongoMessageIdAndTicketType(msgId, req.ticketType()).isPresent()) {
            throw new ApiException(ErrorCode.ADMIN_TICKET_DUPLICATE);
        }

        // [Bước 3] Lưu ModerationTicket PENDING và đẩy cảnh báo real-time tới màn hình Admin
        String aiLabel = doc.getAiMetadata() != null && doc.getAiMetadata().get("predicted_class") != null
                ? String.valueOf(doc.getAiMetadata().get("predicted_class"))
                : "Safe";

        ModerationTicketEntity ticket = ModerationTicketEntity.builder()
                .mongoMessageId(msgId)
                .roomId(roomId)
                .senderId(UUID.fromString(doc.getSenderId()))
                .reporterId(claims.userId())
                .ticketType(req.ticketType())
                .mediaType(doc.getMessageType().name())
                .aiOriginalLabel(aiLabel)
                .moderatorNote(req.reason())
                .status(TicketStatus.PENDING)
                .build();

        ModerationTicketEntity saved = ticketRepository.save(ticket);
        messagingTemplate.convertAndSend(
                "/topic/admin.tickets",
                (Object) Map.of("eventType", "NEW_HIGH_PRIORITY_TICKET", "ticketId", saved.getId(), "ticketType", req.ticketType().name())
        );

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("ticketId", saved.getId(), "status", saved.getStatus().name()));
    }
}
