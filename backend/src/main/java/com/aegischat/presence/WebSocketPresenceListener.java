package com.aegischat.presence;

import java.security.Principal;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/**
 * Lắng nghe vòng đời kết nối WebSocket STOMP để cập nhật trạng thái Online/Offline.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WebSocketPresenceListener {

    private final PresenceService presenceService;

    @EventListener
    public void handleSessionConnected(SessionConnectedEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        UUID userId = parseUserId(event.getUser() != null ? event.getUser() : accessor.getUser());
        if (userId != null) {
            presenceService.onSessionConnected(userId, accessor.getSessionId());
        }
    }

    @EventListener
    public void handleSessionDisconnected(SessionDisconnectEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        UUID userId = parseUserId(event.getUser() != null ? event.getUser() : accessor.getUser());
        presenceService.onSessionDisconnected(event.getSessionId(), userId);
    }

    private static UUID parseUserId(Principal principal) {
        if (principal == null || principal.getName() == null) {
            return null;
        }
        try {
            return UUID.fromString(principal.getName());
        } catch (IllegalArgumentException ex) {
            log.debug("Ignoring non-UUID STOMP principal: {}", principal.getName());
            return null;
        }
    }
}
