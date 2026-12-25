package com.aegischat.sync;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.dto.PolyglotSyncEventDto;
import com.aegischat.common.enums.ModerationStatus;
import com.aegischat.room.ChatMessageRepository;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import tools.jackson.databind.ObjectMapper;

@ExtendWith(MockitoExtension.class)
class PolyglotSyncConsumerTest {

    @Mock
    private ChatMessageRepository chatMessageRepository;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private PolyglotSyncConsumer consumer;

    @BeforeEach
    void setUp() {
        consumer = new PolyglotSyncConsumer(chatMessageRepository, messagingTemplate, new ObjectMapper());
    }

    @Test
    void duplicateOrOlderSyncVersionIsIgnoredIdempotently() {
        ChatMessageDocument doc = new ChatMessageDocument();
        doc.setId("msg-sync-1");
        doc.setRoomId("room-1");
        doc.setModerationStatus(ModerationStatus.OVERRIDDEN_SAFE);
        doc.setSyncVersion(3);

        when(chatMessageRepository.findById("msg-sync-1")).thenReturn(Optional.of(doc));

        PolyglotSyncEventDto stale = new PolyglotSyncEventDto(
                "evt-1", "msg-sync-1", "room-1", "OVERRIDDEN_BLOCKED", Map.of(), 3
        );
        PolyglotSyncEventDto older = new PolyglotSyncEventDto(
                "evt-2", "msg-sync-1", "room-1", "OVERRIDDEN_BLOCKED", Map.of(), 2
        );

        assertFalse(consumer.applySyncEvent(stale));
        assertFalse(consumer.applySyncEvent(older));
        verify(chatMessageRepository, never()).save(any());
        verifyNoInteractions(messagingTemplate);
    }

    @Test
    void newerSyncVersionUpdatesStatusAndBroadcastsStomp() {
        ChatMessageDocument doc = new ChatMessageDocument();
        doc.setId("msg-sync-2");
        doc.setRoomId("room-2");
        doc.setModerationStatus(ModerationStatus.BLOCKED);
        doc.setSyncVersion(1);

        when(chatMessageRepository.findById("msg-sync-2")).thenReturn(Optional.of(doc));
        when(chatMessageRepository.save(any(ChatMessageDocument.class))).thenAnswer(inv -> inv.getArgument(0));

        PolyglotSyncEventDto newer = new PolyglotSyncEventDto(
                "evt-3",
                "msg-sync-2",
                "room-2",
                "OVERRIDDEN_SAFE",
                Map.of("action", "UNBLOCK"),
                2
        );

        assertTrue(consumer.applySyncEvent(newer));
        assertEquals(ModerationStatus.OVERRIDDEN_SAFE, doc.getModerationStatus());
        assertEquals(2, doc.getSyncVersion());
        verify(chatMessageRepository).save(doc);
        verify(messagingTemplate).convertAndSend(eq("/topic/room.room-2"), any(Object.class));
    }
}
