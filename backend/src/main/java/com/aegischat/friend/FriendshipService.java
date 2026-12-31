package com.aegischat.friend;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.entity.ChatRoomEntity;
import com.aegischat.common.entity.FriendshipEntity;
import com.aegischat.common.entity.RoomMemberEntity;
import com.aegischat.common.enums.FolderStatus;
import com.aegischat.common.enums.FriendshipStatus;
import com.aegischat.common.enums.MemberRole;
import com.aegischat.common.enums.RoomType;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.room.ChatRoomRepository;
import com.aegischat.room.RoomMemberRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nghiệp vụ kết bạn hai chiều (F01) và tự động tạo phòng chat 1-1 ({@code DIRECT}) khi chấp nhận.
 *
 * <p>Tác động phụ: ghi {@code friendships}, {@code chat_rooms}, {@code room_members} trên PostgreSQL
 * và đẩy thông báo real-time tới {@code /user/queue/friend-events}.
 */
@Slf4j
@RequiredArgsConstructor
@Service
public class FriendshipService {

    private final FriendshipRepository friendshipRepository;
    private final UserRepository userRepository;
    private final ChatRoomRepository chatRoomRepository;
    private final RoomMemberRepository roomMemberRepository;
    private final SimpMessagingTemplate messagingTemplate;

    /**
     * Gửi lời mời kết bạn tới {@code addresseeId}; mở lại nếu trước đó từng bị từ chối.
     *
     * @throws ApiException 400 tự kết bạn, 404 không tìm thấy người nhận, 403 đã BLOCKED, 409 đang PENDING/ACCEPTED
     */
    @Transactional
    public FriendshipEntity sendRequest(UUID requesterId, UUID addresseeId) {
        if (requesterId.equals(addresseeId)) {
            throw new ApiException(ErrorCode.FRIEND_SELF_ACTION);
        }
        if (!userRepository.existsById(addresseeId)) {
            throw new ApiException(ErrorCode.USER_NOT_FOUND, "Không tìm thấy người dùng nhận lời mời.");
        }

        var existing = friendshipRepository.findBetween(requesterId, addresseeId);
        if (existing.isPresent()) {
            FriendshipEntity f = existing.get();
            if (f.getStatus() == FriendshipStatus.BLOCKED) {
                throw new ApiException(ErrorCode.FRIEND_BLOCKED);
            }
            if (f.getStatus() == FriendshipStatus.PENDING || f.getStatus() == FriendshipStatus.ACCEPTED) {
                throw new ApiException(ErrorCode.FRIEND_ALREADY_EXISTS);
            }
            f.setRequesterId(requesterId);
            f.setAddresseeId(addresseeId);
            f.setStatus(FriendshipStatus.PENDING);
            f.setUpdatedAt(Instant.now());
            return notifyFriendEvent(friendshipRepository.save(f), addresseeId, "FRIEND_REQUEST_RECEIVED");
        }

        FriendshipEntity entity = new FriendshipEntity();
        entity.setRequesterId(requesterId);
        entity.setAddresseeId(addresseeId);
        entity.setStatus(FriendshipStatus.PENDING);
        return notifyFriendEvent(friendshipRepository.save(entity), addresseeId, "FRIEND_REQUEST_RECEIVED");
    }

    /**
     * Chấp nhận lời mời kết bạn (chỉ người nhận mới có quyền) và tạo sẵn phòng {@code DIRECT} giữa hai người.
     *
     * @throws ApiException 403 nếu người gọi không phải {@code addresseeId}, 409 nếu lời mời không còn PENDING
     */
    @Transactional
    public FriendshipEntity acceptRequest(UUID friendshipId, UUID currentUserId) {
        FriendshipEntity entity = friendshipRepository.findById(friendshipId)
                .orElseThrow(() -> new ApiException(ErrorCode.FRIEND_NOT_FOUND));
        if (!entity.getAddresseeId().equals(currentUserId)) {
            throw new ApiException(ErrorCode.AUTH_FORBIDDEN, "Chỉ người nhận mới có thể chấp nhận lời mời kết bạn.");
        }
        if (entity.getStatus() != FriendshipStatus.PENDING) {
            throw new ApiException(ErrorCode.FRIEND_INVALID_STATE);
        }

        entity.setStatus(FriendshipStatus.ACCEPTED);
        entity.setUpdatedAt(Instant.now());
        FriendshipEntity saved = friendshipRepository.save(entity);

        ensureDirectRoom(saved.getRequesterId(), saved.getAddresseeId());
        notifyFriendEvent(saved, saved.getRequesterId(), "FRIEND_REQUEST_ACCEPTED");
        return saved;
    }

    @Transactional
    public void rejectOrCancel(UUID friendshipId, UUID currentUserId) {
        FriendshipEntity entity = friendshipRepository.findById(friendshipId)
                .orElseThrow(() -> new ApiException(ErrorCode.FRIEND_NOT_FOUND));
        if (!entity.getRequesterId().equals(currentUserId) && !entity.getAddresseeId().equals(currentUserId)) {
            throw new ApiException(ErrorCode.AUTH_FORBIDDEN, "Bạn không có quyền thao tác với lời mời kết bạn này.");
        }
        entity.setStatus(FriendshipStatus.REJECTED);
        entity.setUpdatedAt(Instant.now());
        friendshipRepository.save(entity);
    }

    @Transactional
    public void unfriend(UUID currentUserId, UUID otherUserId) {
        FriendshipEntity entity = friendshipRepository.findBetween(currentUserId, otherUserId)
                .orElseThrow(() -> new ApiException(ErrorCode.FRIEND_NOT_FOUND, "Không tìm thấy quan hệ bạn bè."));
        friendshipRepository.delete(entity);
    }

    @Transactional(readOnly = true)
    public List<FriendshipEntity> listFriends(UUID userId) {
        return friendshipRepository.findAllForUserWithStatus(userId, FriendshipStatus.ACCEPTED);
    }

    @Transactional(readOnly = true)
    public List<FriendshipEntity> listRequests(UUID userId, String direction) {
        if ("OUTGOING".equalsIgnoreCase(direction)) {
            return friendshipRepository.findByRequesterIdAndStatus(userId, FriendshipStatus.PENDING);
        }
        return friendshipRepository.findByAddresseeIdAndStatus(userId, FriendshipStatus.PENDING);
    }

    private void ensureDirectRoom(UUID userA, UUID userB) {
        if (chatRoomRepository.findDirectRoomBetween(userA, userB, RoomType.DIRECT).isPresent()) {
            return;
        }
        ChatRoomEntity room = new ChatRoomEntity();
        room.setRoomType(RoomType.DIRECT);
        room.setCreatedBy(userA);
        ChatRoomEntity savedRoom = chatRoomRepository.save(room);

        for (UUID uid : List.of(userA, userB)) {
            RoomMemberEntity m = new RoomMemberEntity();
            m.setRoomId(savedRoom.getId());
            m.setUserId(uid);
            m.setMemberRole(MemberRole.MEMBER);
            m.setFolderStatus(FolderStatus.INBOX);
            roomMemberRepository.save(m);
        }
    }

    private FriendshipEntity notifyFriendEvent(FriendshipEntity f, UUID targetUserId, String eventType) {
        messagingTemplate.convertAndSendToUser(
                targetUserId.toString(),
                "/queue/friend-events",
                Map.of("type", eventType, "friendshipId", f.getId(), "requesterId", f.getRequesterId(), "addresseeId", f.getAddresseeId())
        );
        return f;
    }
}
