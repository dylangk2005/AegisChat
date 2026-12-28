package com.aegischat.presence;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.entity.UserEntity;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;

@ExtendWith(MockitoExtension.class)
class PresenceServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private PresenceService service;

    @BeforeEach
    void setUp() {
        service = new PresenceService(userRepository, messagingTemplate);
    }

    @Test
    void multiTabConnectAndDisconnectTracksPresenceAccurately() {
        UUID userId = UUID.randomUUID();

        // First tab connects -> transitions 0 -> 1, broadcasts online=true
        service.onSessionConnected(userId, "sess-1");
        assertTrue(service.isOnline(userId));
        ArgumentCaptor<PresenceService.PresenceEvent> eventCap =
                ArgumentCaptor.forClass(PresenceService.PresenceEvent.class);
        verify(messagingTemplate, times(1)).convertAndSend(eq(PresenceService.TOPIC_PRESENCE), eventCap.capture());
        assertTrue(eventCap.getValue().online());
        assertEquals(userId, eventCap.getValue().userId());

        // Second tab connects -> stays online, no duplicate broadcast
        service.onSessionConnected(userId, "sess-2");
        assertTrue(service.isOnline(userId));
        verify(messagingTemplate, times(1)).convertAndSend(eq(PresenceService.TOPIC_PRESENCE), any(Object.class));

        // Closing first tab -> second tab still active, stays online, no DB write
        service.onSessionDisconnected("sess-1", userId);
        assertTrue(service.isOnline(userId));
        verify(userRepository, never()).updateLastSeenAt(any(), any());
        verify(messagingTemplate, times(1)).convertAndSend(eq(PresenceService.TOPIC_PRESENCE), any(Object.class));

        // Closing last tab -> transitions 1 -> 0, updates lastSeenAt, broadcasts online=false
        service.onSessionDisconnected("sess-2", userId);
        assertFalse(service.isOnline(userId));
        verify(userRepository, times(1)).updateLastSeenAt(eq(userId), any(Instant.class));
        verify(messagingTemplate, times(2)).convertAndSend(eq(PresenceService.TOPIC_PRESENCE), eventCap.capture());
        assertFalse(eventCap.getValue().online());
    }

    @Test
    void queryStatusesReturnsLiveOnlineAndPersistedLastSeenAt() {
        UUID onlineId = UUID.randomUUID();
        UUID offlineId = UUID.randomUUID();
        Instant past = Instant.parse("2026-12-28T10:00:00Z");

        service.onSessionConnected(onlineId, "sess-online");

        UserEntity offlineUser = new UserEntity();
        offlineUser.setId(offlineId);
        offlineUser.setLastSeenAt(past);
        when(userRepository.findAllById(any())).thenReturn(List.of(offlineUser));

        Map<UUID, PresenceService.PresenceStatus> result = service.queryStatuses(List.of(onlineId, offlineId));
        assertTrue(result.get(onlineId).online());
        assertFalse(result.get(offlineId).online());
        assertEquals(past, result.get(offlineId).lastSeenAt());
    }
}
