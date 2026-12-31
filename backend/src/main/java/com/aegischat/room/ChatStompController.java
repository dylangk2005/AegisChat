package com.aegischat.room;

import com.aegischat.common.document.ChatMessageDocument;
import java.security.Principal;
import java.util.Map;
import java.util.UUID;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

@Controller
public class ChatStompController {

    private final RoomService roomService;
    private final SimpMessagingTemplate messagingTemplate;

    public ChatStompController(RoomService roomService, SimpMessagingTemplate messagingTemplate) {
        this.roomService = roomService;
        this.messagingTemplate = messagingTemplate;
    }

    public record SendTextPayload(UUID roomId, String textContent) {}

    public record TypingPayload(UUID roomId, boolean isTyping) {}

    public record ReceiptPayload(UUID roomId) {}

    @MessageMapping("/chat.sendText")
    public void sendText(@Payload SendTextPayload payload, Principal principal) {
        UUID senderId = UUID.fromString(principal.getName());
        ChatMessageDocument doc = roomService.saveTextMessage(payload.roomId(), senderId, payload.textContent());
        messagingTemplate.convertAndSend(
                "/topic/room." + payload.roomId(),
                (Object) Map.of(
                        "eventType", "NEW_MESSAGE_TEXT",
                        "message", doc
                )
        );
        String rawText = doc.getTextContent() != null ? doc.getTextContent().trim() : "";
        String previewText = rawText.length() > 100 ? rawText.substring(0, 100) + "…" : rawText;
        Map<String, Object> roomEvent = Map.of(
                "eventType", "NEW_MESSAGE_TEXT",
                "roomId", payload.roomId().toString(),
                "senderId", senderId.toString(),
                "createdAt", doc.getCreatedAt().toString(),
                "previewText", previewText
        );
        for (UUID memberId : roomService.listRoomMemberIds(payload.roomId())) {
            messagingTemplate.convertAndSendToUser(
                    memberId.toString(),
                    "/queue/room-events",
                    (Object) roomEvent
            );
        }
    }

    @MessageMapping("/chat.typing")
    public void typing(@Payload TypingPayload payload, Principal principal) {
        UUID userId = UUID.fromString(principal.getName());
        if (!roomService.canBroadcastTyping(payload.roomId(), userId)) {
            return;
        }
        Map<String, Object> typingEvent = Map.of(
                "eventType", "TYPING",
                "roomId", payload.roomId().toString(),
                "userId", userId.toString(),
                "isTyping", payload.isTyping()
        );
        messagingTemplate.convertAndSend(
                "/topic/room." + payload.roomId(),
                (Object) typingEvent
        );
        for (UUID memberId : roomService.listRoomMemberIds(payload.roomId())) {
            messagingTemplate.convertAndSendToUser(
                    memberId.toString(),
                    "/queue/room-events",
                    (Object) typingEvent
            );
        }
    }

    @MessageMapping("/chat.delivered")
    public void markDelivered(@Payload ReceiptPayload payload, Principal principal) {
        UUID userId = UUID.fromString(principal.getName());
        roomService.markDelivered(payload.roomId(), userId).ifPresent(member -> {
            Map<String, Object> event = RoomService.buildReceiptEvent(member);
            messagingTemplate.convertAndSend("/topic/room." + payload.roomId(), (Object) event);
            for (UUID memberId : roomService.listRoomMemberIds(payload.roomId())) {
                messagingTemplate.convertAndSendToUser(memberId.toString(), "/queue/room-events", (Object) event);
            }
        });
    }

    @MessageMapping("/chat.read")
    public void markRead(@Payload ReceiptPayload payload, Principal principal) {
        UUID userId = UUID.fromString(principal.getName());
        roomService.markRead(payload.roomId(), userId).ifPresent(member -> {
            Map<String, Object> event = RoomService.buildReceiptEvent(member);
            messagingTemplate.convertAndSend("/topic/room." + payload.roomId(), (Object) event);
            for (UUID memberId : roomService.listRoomMemberIds(payload.roomId())) {
                messagingTemplate.convertAndSendToUser(memberId.toString(), "/queue/room-events", (Object) event);
            }
        });
    }
}
