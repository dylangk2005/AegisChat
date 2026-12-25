package com.aegischat.room;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.dto.ChatMessageViewDto;
import com.aegischat.common.dto.RoomDtos.ChatRoomDto;
import com.aegischat.common.entity.ChatRoomEntity;
import com.aegischat.common.entity.RoomMemberEntity;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.FolderStatus;
import com.aegischat.common.enums.FriendshipStatus;
import com.aegischat.common.enums.MemberRole;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.ModerationStatus;
import com.aegischat.common.enums.RoomType;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.mapper.RoomMapper;
import com.aegischat.friend.FriendshipRepository;
import com.aegischat.sync.MediaAccessFilterService;
import java.time.Instant;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nghiệp vụ phòng chat (DIRECT/GROUP), lưu tin nhắn văn bản vào MongoDB và lọc lịch sử theo quyền người xem.
 *
 * <p>Bất biến: mọi lịch sử trả về qua {@code listMessages} đều đi qua {@link MediaAccessFilterService}
 * để ẩn URL gốc với {@code MINOR} chưa duyệt và trạng thái {@code BLOCKED}.
 */
@Slf4j
@RequiredArgsConstructor
@Service
public class RoomService {

    private static final Pattern URL_PATTERN = Pattern.compile("https?://[^\\s]+");

    private final ChatRoomRepository chatRoomRepository;
    private final RoomMemberRepository roomMemberRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final FriendshipRepository friendshipRepository;
    private final UserRepository userRepository;
    private final MediaAccessFilterService mediaAccessFilterService;
    private final RoomMapper roomMapper;

    /** Liệt kê danh sách phòng thuộc thư mục cá nhân của người dùng. */
    @Transactional(readOnly = true)
    public List<ChatRoomEntity> listRooms(UUID userId, FolderStatus folder) {
        List<RoomMemberEntity> memberships = roomMemberRepository.findByUserIdAndFolderStatus(userId, folder);
        List<UUID> roomIds = memberships.stream().map(RoomMemberEntity::getRoomId).toList();
        return chatRoomRepository.findAllById(roomIds);
    }

    /** Liệt kê danh sách phòng và tự động gắn tên đối phương cho mọi phòng chat 1-1 ({@code DIRECT}). */
    @Transactional(readOnly = true)
    public List<ChatRoomDto> listRoomDtos(UUID viewerId, FolderStatus folder) {
        List<ChatRoomEntity> rooms = listRooms(viewerId, folder);
        return toRoomDtosForViewer(rooms, viewerId);
    }

    /** Chuyển đổi 1 phòng sang DTO theo ngữ cảnh người xem (phòng 1-1 chỉ hiển thị tên đối phương). */
    @Transactional(readOnly = true)
    public ChatRoomDto toRoomDtoForViewer(ChatRoomEntity room, UUID viewerId) {
        List<ChatRoomDto> mapped = toRoomDtosForViewer(List.of(room), viewerId);
        return mapped.isEmpty() ? roomMapper.toRoomDto(room) : mapped.getFirst();
    }

    private List<ChatRoomDto> toRoomDtosForViewer(List<ChatRoomEntity> rooms, UUID viewerId) {
        if (rooms.isEmpty()) {
            return List.of();
        }
        List<UUID> directRoomIds = rooms.stream()
                .filter(r -> r.getRoomType() == RoomType.DIRECT)
                .map(ChatRoomEntity::getId)
                .toList();

        Map<UUID, UUID> peerByRoomId = new HashMap<>();
        if (!directRoomIds.isEmpty()) {
            for (RoomMemberEntity m : roomMemberRepository.findByRoomIdIn(directRoomIds)) {
                if (!m.getUserId().equals(viewerId)) {
                    peerByRoomId.putIfAbsent(m.getRoomId(), m.getUserId());
                }
            }
        }

        Map<UUID, UserEntity> usersById = new HashMap<>();
        if (!peerByRoomId.isEmpty()) {
            userRepository.findAllById(new HashSet<>(peerByRoomId.values()))
                    .forEach(u -> usersById.put(u.getId(), u));
        }

        return rooms.stream().map(room -> {
            ChatRoomDto dto = roomMapper.toRoomDto(room);
            if (room.getRoomType() == RoomType.DIRECT) {
                UUID peerId = peerByRoomId.get(room.getId());
                UserEntity peer = peerId != null ? usersById.get(peerId) : null;
                String peerName = peer != null ? peer.getDisplayName() : dto.name();
                return new ChatRoomDto(
                        dto.id(), peerName, dto.roomType(), dto.avatarObjectKey(),
                        dto.themeColor(), dto.createdBy(), dto.createdAt(), peerId
                );
            }
            return dto;
        }).toList();
    }

    /** Tạo phòng 1-1 (tôn trọng cài đặt chặn tin nhắn người lạ) hoặc phòng nhóm (chỉ thêm bạn ACCEPTED). */
    @Transactional
    public ChatRoomEntity createRoom(UUID creatorId, RoomType roomType, String name, List<UUID> memberIds) {
        if (roomType == RoomType.DIRECT) {
            if (memberIds == null || memberIds.size() != 1) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "DIRECT room requires exactly 1 target userId.");
            }
            UUID targetId = memberIds.getFirst();
            if (targetId.equals(creatorId)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Cannot create DIRECT room with yourself.");
            }
            var existing = chatRoomRepository.findDirectRoomBetween(creatorId, targetId, RoomType.DIRECT);
            if (existing.isPresent()) {
                return existing.get();
            }
            var friendship = friendshipRepository.findBetween(creatorId, targetId);
            boolean areFriends = friendship.isPresent() && friendship.get().getStatus() == FriendshipStatus.ACCEPTED;
            if (friendship.isPresent() && friendship.get().getStatus() == FriendshipStatus.BLOCKED) {
                throw new ApiException(HttpStatus.FORBIDDEN, "User communication is blocked.");
            }
            UserEntity target = userRepository.findById(targetId)
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Target user not found."));
            if (!areFriends && !target.isAllowStrangerMessages()) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Target user does not allow stranger messages.");
            }

            ChatRoomEntity room = new ChatRoomEntity();
            room.setRoomType(RoomType.DIRECT);
            room.setCreatedBy(creatorId);
            ChatRoomEntity saved = chatRoomRepository.save(room);

            RoomMemberEntity m1 = new RoomMemberEntity();
            m1.setRoomId(saved.getId());
            m1.setUserId(creatorId);
            m1.setMemberRole(MemberRole.MEMBER);
            m1.setFolderStatus(FolderStatus.INBOX);

            RoomMemberEntity m2 = new RoomMemberEntity();
            m2.setRoomId(saved.getId());
            m2.setUserId(targetId);
            m2.setMemberRole(MemberRole.MEMBER);
            m2.setFolderStatus(areFriends ? FolderStatus.INBOX : FolderStatus.REQUEST);

            roomMemberRepository.saveAll(List.of(m1, m2));
            return saved;
        }

        ChatRoomEntity group = new ChatRoomEntity();
        group.setRoomType(RoomType.GROUP);
        group.setName(name != null && !name.isBlank() ? name.trim() : "New Group");
        group.setCreatedBy(creatorId);
        ChatRoomEntity savedGroup = chatRoomRepository.save(group);

        RoomMemberEntity owner = new RoomMemberEntity();
        owner.setRoomId(savedGroup.getId());
        owner.setUserId(creatorId);
        owner.setMemberRole(MemberRole.OWNER);
        owner.setFolderStatus(FolderStatus.INBOX);
        roomMemberRepository.save(owner);

        if (memberIds != null) {
            for (UUID uid : memberIds) {
                if (uid.equals(creatorId)) continue;
                var f = friendshipRepository.findBetween(creatorId, uid);
                if (f.isEmpty() || f.get().getStatus() != FriendshipStatus.ACCEPTED) {
                    throw new ApiException(HttpStatus.FORBIDDEN, "Group members must be ACCEPTED friends first.");
                }
                RoomMemberEntity member = new RoomMemberEntity();
                member.setRoomId(savedGroup.getId());
                member.setUserId(uid);
                member.setMemberRole(MemberRole.MEMBER);
                member.setFolderStatus(FolderStatus.INBOX);
                roomMemberRepository.save(member);
            }
        }
        return savedGroup;
    }

    /** [SECURITY] Khẳng định {@code userId} là thành viên hợp lệ của {@code roomId}, ném 403 nếu không. */
    public RoomMemberEntity assertRoomMember(UUID roomId, UUID userId) {
        return roomMemberRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "User is not a member of this room."));
    }

    /** Lưu tin nhắn văn bản kèm danh sách link trích xuất vào MongoDB. */
    public ChatMessageDocument saveTextMessage(UUID roomId, UUID senderId, String textContent) {
        assertRoomMember(roomId, senderId);
        ChatMessageDocument doc = new ChatMessageDocument();
        doc.setId(UUID.randomUUID().toString());
        doc.setRoomId(roomId.toString());
        doc.setSenderId(senderId.toString());
        doc.setMessageType(MessageType.TEXT);
        doc.setModerationStatus(ModerationStatus.SAFE);
        doc.setTextContent(textContent);
        doc.setExtractedLinks(extractLinks(textContent));
        doc.setCreatedAt(Instant.now());
        doc.setUpdatedAt(Instant.now());
        return chatMessageRepository.save(doc);
    }

    @Transactional(readOnly = true)
    public List<ChatMessageViewDto> listMessages(UUID roomId, UUID viewerId, int size) {
        assertRoomMember(roomId, viewerId);
        UserEntity viewer = userRepository.findById(viewerId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Viewer not found."));
        return chatMessageRepository.findByRoomIdOrderByCreatedAtDesc(roomId.toString(), PageRequest.of(0, size)).stream()
                .map(doc -> mediaAccessFilterService.toClientView(doc, viewer))
                .toList();
    }

    @Transactional
    public RoomMemberEntity updateMemberState(UUID roomId, UUID userId, FolderStatus folderStatus, Boolean isMuted) {
        RoomMemberEntity member = assertRoomMember(roomId, userId);
        if (folderStatus != null) {
            member.setFolderStatus(folderStatus);
            if (folderStatus == FolderStatus.RESTRICTED) {
                member.setMuted(true);
            }
        }
        if (isMuted != null) {
            member.setMuted(isMuted);
        }
        return roomMemberRepository.save(member);
    }

    private static List<String> extractLinks(String text) {
        if (text == null || text.isBlank()) return List.of();
        List<String> links = new ArrayList<>();
        Matcher m = URL_PATTERN.matcher(text);
        while (m.find()) {
            links.add(m.group());
        }
        return links;
    }
}
