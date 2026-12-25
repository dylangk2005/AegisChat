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
    }

    @MessageMapping("/chat.typing")
    public void typing(@Payload TypingPayload payload, Principal principal) {
        messagingTemplate.convertAndSend(
                "/topic/room." + payload.roomId(),
                (Object) Map.of(
                        "eventType", "TYPING",
                        "userId", principal.getName(),
                        "isTyping", payload.isTyping()
                )
        );
    }
}
