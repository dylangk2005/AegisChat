package com.aegischat.presence;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.entity.UserEntity;
import java.time.Instant;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

/**
 * Theo dõi trạng thái Online/Offline thời gian thực theo từng phiên STOMP WebSocket (hỗ trợ nhiều tab).
 *
 * <p>Một người dùng chỉ chuyển Offline và cập nhật {@code last_seen_at} khi toàn bộ phiên kết nối của họ đóng lại.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PresenceService {

    public static final String TOPIC_PRESENCE = "/topic/presence";
    private static final int MAX_QUERY_SIZE = 200;

    public record PresenceStatus(UUID userId, boolean online, Instant lastSeenAt) {}

    public record PresenceEvent(String eventType, UUID userId, boolean online, Instant lastSeenAt) {}

    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;

    private final ConcurrentHashMap<UUID, Set<String>> userSessions = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, UUID> sessionToUser = new ConcurrentHashMap<>();

    public void onSessionConnected(UUID userId, String sessionId) {
        if (userId == null || sessionId == null || sessionId.isBlank()) {
            return;
        }
        UUID previousOwner = sessionToUser.put(sessionId, userId);
        if (previousOwner != null && !previousOwner.equals(userId)) {
            onSessionDisconnectedInternal(sessionId, previousOwner);
            sessionToUser.put(sessionId, userId);
        }

        AtomicBoolean becameOnline = new AtomicBoolean(false);
        userSessions.compute(userId, (key, existing) -> {
            Set<String> sessions = existing != null ? existing : ConcurrentHashMap.newKeySet();
            if (sessions.isEmpty()) {
                becameOnline.set(true);
            }
            sessions.add(sessionId);
            return sessions;
        });

        if (becameOnline.get()) {
            Instant now = Instant.now();
            messagingTemplate.convertAndSend(
                    TOPIC_PRESENCE,
                    new PresenceEvent("PRESENCE_UPDATED", userId, true, now)
            );
            log.debug("User {} came online (session={})", userId, sessionId);
        }
    }

    public void onSessionDisconnected(String sessionId, UUID fallbackUserId) {
        UUID userId = sessionId != null ? sessionToUser.remove(sessionId) : null;
        if (userId == null) {
            userId = fallbackUserId;
        }
        if (userId == null || sessionId == null || sessionId.isBlank()) {
            return;
        }
        onSessionDisconnectedInternal(sessionId, userId);
    }

    private void onSessionDisconnectedInternal(String sessionId, UUID userId) {
        AtomicBoolean wentOffline = new AtomicBoolean(false);
        userSessions.computeIfPresent(userId, (key, sessions) -> {
            sessions.remove(sessionId);
            if (sessions.isEmpty()) {
                wentOffline.set(true);
                return null;
            }
            return sessions;
        });

        if (wentOffline.get()) {
            Instant now = Instant.now();
            try {
                userRepository.updateLastSeenAt(userId, now);
            } catch (Exception ex) {
                log.warn("Failed to update lastSeenAt for user {}: {}", userId, ex.getMessage());
            }
            messagingTemplate.convertAndSend(
                    TOPIC_PRESENCE,
                    new PresenceEvent("PRESENCE_UPDATED", userId, false, now)
            );
            log.debug("User {} went offline (lastSession={})", userId, sessionId);
        }
    }

    public boolean isOnline(UUID userId) {
        if (userId == null) {
            return false;
        }
        Set<String> sessions = userSessions.get(userId);
        return sessions != null && !sessions.isEmpty();
    }

    public Map<UUID, PresenceStatus> queryStatuses(Collection<UUID> rawIds) {
        if (rawIds == null || rawIds.isEmpty()) {
            return Map.of();
        }
        Set<UUID> uniqueIds = new LinkedHashSet<>();
        for (UUID id : rawIds) {
            if (id != null) {
                uniqueIds.add(id);
                if (uniqueIds.size() >= MAX_QUERY_SIZE) {
                    break;
                }
            }
        }
        if (uniqueIds.isEmpty()) {
            return Map.of();
        }

        List<UserEntity> users = userRepository.findAllById(uniqueIds);
        Map<UUID, Instant> lastSeenMap = new LinkedHashMap<>();
        for (UserEntity u : users) {
            lastSeenMap.put(u.getId(), u.getLastSeenAt());
        }

        Map<UUID, PresenceStatus> result = new LinkedHashMap<>();
        for (UUID id : uniqueIds) {
            result.put(id, new PresenceStatus(id, isOnline(id), lastSeenMap.get(id)));
        }
        return result;
    }
}
