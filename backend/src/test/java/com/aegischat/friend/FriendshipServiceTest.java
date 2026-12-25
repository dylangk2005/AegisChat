package com.aegischat.friend;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.entity.ChatRoomEntity;
import com.aegischat.common.entity.FriendshipEntity;
import com.aegischat.common.entity.RoomMemberEntity;
import com.aegischat.common.enums.FriendshipStatus;
import com.aegischat.common.enums.RoomType;
import com.aegischat.common.exception.ApiException;
import com.aegischat.room.ChatRoomRepository;
import com.aegischat.room.RoomMemberRepository;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;

@ExtendWith(MockitoExtension.class)
class FriendshipServiceTest {

    @Mock
    private FriendshipRepository friendshipRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private ChatRoomRepository chatRoomRepository;
    @Mock
    private RoomMemberRepository roomMemberRepository;
    @Mock
    private SimpMessagingTemplate messagingTemplate;

    private FriendshipService friendshipService;

    @BeforeEach
    void setUp() {
        friendshipService = new FriendshipService(
                friendshipRepository,
                userRepository,
                chatRoomRepository,
                roomMemberRepository,
                messagingTemplate
        );
    }

    @Test
    void sendRequestToSelfThrowsBadRequest() {
        UUID userId = UUID.randomUUID();
        ApiException ex = assertThrows(ApiException.class, () -> friendshipService.sendRequest(userId, userId));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void sendDuplicatePendingRequestThrowsConflict() {
        UUID reqId = UUID.randomUUID();
        UUID addrId = UUID.randomUUID();
        when(userRepository.existsById(addrId)).thenReturn(true);

        FriendshipEntity existing = new FriendshipEntity();
        existing.setStatus(FriendshipStatus.PENDING);
        when(friendshipRepository.findBetween(reqId, addrId)).thenReturn(Optional.of(existing));

        ApiException ex = assertThrows(ApiException.class, () -> friendshipService.sendRequest(reqId, addrId));
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
    }

    @Test
    void acceptByNonAddresseeThrowsForbidden() {
        UUID fId = UUID.randomUUID();
        UUID requesterId = UUID.randomUUID();
        UUID addresseeId = UUID.randomUUID();

        FriendshipEntity entity = new FriendshipEntity();
        entity.setId(fId);
        entity.setRequesterId(requesterId);
        entity.setAddresseeId(addresseeId);
        entity.setStatus(FriendshipStatus.PENDING);

        when(friendshipRepository.findById(fId)).thenReturn(Optional.of(entity));

        ApiException ex = assertThrows(ApiException.class, () -> friendshipService.acceptRequest(fId, requesterId));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void acceptRequestCreatesDirectRoomAndMembers() {
        UUID fId = UUID.randomUUID();
        UUID requesterId = UUID.randomUUID();
        UUID addresseeId = UUID.randomUUID();
        UUID roomId = UUID.randomUUID();

        FriendshipEntity entity = new FriendshipEntity();
        entity.setId(fId);
        entity.setRequesterId(requesterId);
        entity.setAddresseeId(addresseeId);
        entity.setStatus(FriendshipStatus.PENDING);

        when(friendshipRepository.findById(fId)).thenReturn(Optional.of(entity));
        when(friendshipRepository.save(any(FriendshipEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(chatRoomRepository.findDirectRoomBetween(requesterId, addresseeId, RoomType.DIRECT)).thenReturn(Optional.empty());
        when(chatRoomRepository.save(any(ChatRoomEntity.class))).thenAnswer(inv -> {
            ChatRoomEntity room = inv.getArgument(0);
            room.setId(roomId);
            return room;
        });

        FriendshipEntity saved = friendshipService.acceptRequest(fId, addresseeId);

        assertEquals(FriendshipStatus.ACCEPTED, saved.getStatus());
        verify(chatRoomRepository).save(argThat(room -> room.getRoomType() == RoomType.DIRECT));
        verify(roomMemberRepository, times(2)).save(any(RoomMemberEntity.class));
        verify(messagingTemplate).convertAndSendToUser(eq(requesterId.toString()), eq("/queue/friend-events"), any());
    }
}
