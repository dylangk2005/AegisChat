package com.aegischat.room;

import com.aegischat.auth.AvatarService;
import com.aegischat.auth.UserRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.dto.ChatMessageViewDto;
import com.aegischat.common.dto.RoomDtos.ChatRoomDto;
import com.aegischat.common.dto.RoomDtos.GroupMemberAvatarDto;
import com.aegischat.common.dto.RoomDtos.RoomMemberProfileDto;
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
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.common.mapper.RoomMapper;
import com.aegischat.friend.FriendshipRepository;
import com.aegischat.sync.MediaAccessFilterService;
import java.text.Normalizer;
import java.time.Instant;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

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
    private final AvatarService avatarService;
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
        return toRoomDtosForViewer(rooms, viewerId, true);
    }

    /** Tìm kiếm phòng chat mà người dùng là thành viên (bao gồm cả nhóm/đoạn chat đã ẩn sau khi xóa). */
    @Transactional(readOnly = true)
    public List<ChatRoomDto> searchRoomsForUser(UUID viewerId, String rawQuery) {
        if (rawQuery == null || rawQuery.isBlank()) {
            return List.of();
        }
        String needle = normalizeSearchText(rawQuery);
        if (needle.isEmpty()) {
            return List.of();
        }
        List<UUID> roomIds = roomMemberRepository.findByUserId(viewerId).stream()
                .filter(m -> m.getFolderStatus() == FolderStatus.INBOX || m.getFolderStatus() == FolderStatus.ARCHIVED)
                .map(RoomMemberEntity::getRoomId)
                .toList();
        if (roomIds.isEmpty()) {
            return List.of();
        }
        List<ChatRoomEntity> rooms = chatRoomRepository.findAllById(roomIds);
        return toRoomDtosForViewer(rooms, viewerId, false).stream()
                .filter(dto -> normalizeSearchText(dto.name()).contains(needle))
                .toList();
    }

    private static String normalizeSearchText(String text) {
        if (text == null) {
            return "";
        }
        String decomposed = Normalizer.normalize(text.trim(), Normalizer.Form.NFD);
        return decomposed.replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'd')
                .toLowerCase(Locale.ROOT);
    }

    /** Chuyển đổi 1 phòng sang DTO theo ngữ cảnh người xem (phòng 1-1 chỉ hiển thị tên đối phương). */
    @Transactional(readOnly = true)
    public ChatRoomDto toRoomDtoForViewer(ChatRoomEntity room, UUID viewerId) {
        List<ChatRoomDto> mapped = toRoomDtosForViewer(List.of(room), viewerId, false);
        return mapped.isEmpty() ? roomMapper.toRoomDto(room) : mapped.getFirst();
    }

    /** Lấy danh sách ID thành viên của phòng (phục vụ phát sự kiện WebSocket cá nhân). */
    @Transactional(readOnly = true)
    public List<UUID> listRoomMemberIds(UUID roomId) {
        return roomMemberRepository.findByRoomId(roomId).stream()
                .map(RoomMemberEntity::getUserId)
                .toList();
    }

    /** Lấy danh sách các phòng nhóm chung mà cả hai người dùng đang cùng tham gia. */
    @Transactional(readOnly = true)
    public List<ChatRoomDto> listMutualGroups(UUID viewerId, UUID targetUserId) {
        if (viewerId == null || targetUserId == null || viewerId.equals(targetUserId)) {
            return List.of();
        }
        List<ChatRoomEntity> groups = chatRoomRepository.findMutualGroupRooms(viewerId, targetUserId);
        return toRoomDtosForViewer(groups, viewerId, false);
    }

    private List<ChatRoomDto> toRoomDtosForViewer(List<ChatRoomEntity> rooms, UUID viewerId, boolean filterHidden) {
        if (rooms.isEmpty()) {
            return List.of();
        }
        List<UUID> allRoomIds = rooms.stream().map(ChatRoomEntity::getId).toList();
        List<String> roomIdStrings = allRoomIds.stream().map(UUID::toString).toList();

        Map<UUID, UUID> peerByRoomId = new HashMap<>();
        Map<UUID, List<RoomMemberEntity>> groupMembersByRoom = new HashMap<>();
        Map<UUID, RoomMemberEntity> viewerMemberByRoom = new HashMap<>();
        Map<String, String> nicknameByRoomAndUser = new HashMap<>();
        Map<UUID, Instant> maxOtherDeliveredByRoom = new HashMap<>();
        Map<UUID, Instant> maxOtherReadByRoom = new HashMap<>();
        Map<UUID, RoomType> roomTypeById = new HashMap<>();
        for (ChatRoomEntity r : rooms) {
            roomTypeById.put(r.getId(), r.getRoomType());
        }

        List<RoomMemberEntity> memberships = roomMemberRepository.findByRoomIdIn(allRoomIds);
        if (memberships != null) {
            for (RoomMemberEntity m : memberships) {
                if (roomTypeById.get(m.getRoomId()) == RoomType.GROUP) {
                    groupMembersByRoom.computeIfAbsent(m.getRoomId(), k -> new ArrayList<>()).add(m);
                }
                if (m.getUserId().equals(viewerId)) {
                    viewerMemberByRoom.put(m.getRoomId(), m);
                } else {
                    if (roomTypeById.get(m.getRoomId()) == RoomType.DIRECT) {
                        peerByRoomId.putIfAbsent(m.getRoomId(), m.getUserId());
                    }
                    if (m.getLastDeliveredAt() != null) {
                        Instant cur = maxOtherDeliveredByRoom.get(m.getRoomId());
                        if (cur == null || m.getLastDeliveredAt().isAfter(cur)) {
                            maxOtherDeliveredByRoom.put(m.getRoomId(), m.getLastDeliveredAt());
                        }
                    }
                    if (m.getLastReadAt() != null) {
                        Instant cur = maxOtherReadByRoom.get(m.getRoomId());
                        if (cur == null || m.getLastReadAt().isAfter(cur)) {
                            maxOtherReadByRoom.put(m.getRoomId(), m.getLastReadAt());
                        }
                    }
                }
                if (m.getNickname() != null && !m.getNickname().isBlank()) {
                    nicknameByRoomAndUser.put(m.getRoomId() + ":" + m.getUserId(), m.getNickname().trim());
                }
            }
        }

        Map<UUID, ChatMessageDocument> latestByRoomId = new HashMap<>();
        List<ChatMessageDocument> latestDocs = chatMessageRepository.findLatestMessagesByRoomIds(roomIdStrings);
        if (latestDocs != null) {
            for (ChatMessageDocument doc : latestDocs) {
                UUID rid = parseUuidOrNull(doc.getRoomId());
                if (rid != null) {
                    latestByRoomId.put(rid, doc);
                }
            }
        }

        Set<UUID> neededUserIds = new HashSet<>(peerByRoomId.values());
        for (List<RoomMemberEntity> gms : groupMembersByRoom.values()) {
            for (RoomMemberEntity gm : gms) {
                neededUserIds.add(gm.getUserId());
            }
        }
        for (ChatMessageDocument doc : latestByRoomId.values()) {
            UUID sid = parseUuidOrNull(doc.getSenderId());
            if (sid != null) {
                neededUserIds.add(sid);
            }
        }

        Map<UUID, UserEntity> usersById = new HashMap<>();
        if (!neededUserIds.isEmpty()) {
            userRepository.findAllById(neededUserIds)
                    .forEach(u -> usersById.put(u.getId(), u));
        }

        return rooms.stream().map(room -> {
            RoomMemberEntity viewerMember = viewerMemberByRoom.get(room.getId());
            ChatMessageDocument latest = latestByRoomId.get(room.getId());
            if (filterHidden && viewerMember != null && viewerMember.getHiddenAt() != null) {
                boolean hasNewerAfterHide = latest != null
                        && latest.getCreatedAt() != null
                        && latest.getCreatedAt().isAfter(viewerMember.getHiddenAt());
                if (!hasNewerAfterHide) {
                    return null;
                }
            }
            if (viewerMember != null && viewerMember.getClearedAt() != null && latest != null) {
                boolean isAfterClear = latest.getCreatedAt() != null
                        && latest.getCreatedAt().isAfter(viewerMember.getClearedAt());
                if (!isAfterClear) {
                    latest = null;
                }
            }

            ChatRoomDto dto = roomMapper.toRoomDto(room);
            String preview = formatMessagePreview(latest);
            Instant lastAt = latest != null ? latest.getCreatedAt() : null;
            UUID senderId = latest != null ? parseUuidOrNull(latest.getSenderId()) : null;
            String senderName = null;
            if (senderId != null) {
                senderName = nicknameByRoomAndUser.get(room.getId() + ":" + senderId);
                if (senderName == null) {
                    UserEntity sender = usersById.get(senderId);
                    senderName = sender != null ? sender.getDisplayName() : null;
                }
            }
            MessageType lastType = latest != null ? latest.getMessageType() : null;
            ModerationStatus lastStatus = latest != null ? latest.getModerationStatus() : null;
            Instant peerMaxDelivered = maxOtherDeliveredByRoom.get(room.getId());
            Instant peerMaxRead = maxOtherReadByRoom.get(room.getId());
            boolean isMuted = viewerMember != null && viewerMember.isMuted();
            Instant pinnedAt = viewerMember != null ? viewerMember.getPinnedAt() : null;
            boolean markedUnread = viewerMember != null && viewerMember.isMarkedUnread();
            Instant baseline = null;
            if (viewerMember != null) {
                Instant lr = viewerMember.getLastReadAt();
                Instant cl = viewerMember.getClearedAt();
                if (lr != null && cl != null) {
                    baseline = lr.isAfter(cl) ? lr : cl;
                } else {
                    baseline = lr != null ? lr : cl;
                }
            }
            int unreadCount = 0;
            if (latest != null
                    && latest.getCreatedAt() != null
                    && !viewerId.toString().equals(latest.getSenderId())
                    && (baseline == null || latest.getCreatedAt().isAfter(baseline))) {
                long cnt = baseline == null
                        ? chatMessageRepository.countByRoomIdAndSenderIdNot(room.getId().toString(), viewerId.toString())
                        : chatMessageRepository.countByRoomIdAndSenderIdNotAndCreatedAtAfter(
                                room.getId().toString(), viewerId.toString(), baseline
                        );
                unreadCount = (int) Math.max(1L, Math.min(999L, cnt));
            }

            if (room.getRoomType() == RoomType.DIRECT) {
                UUID peerId = peerByRoomId.get(room.getId());
                UserEntity peer = peerId != null ? usersById.get(peerId) : null;
                String peerName = peer != null ? peer.getDisplayName() : dto.name();
                String peerAvatar = peer != null ? peer.getAvatarObjectKey() : dto.avatarObjectKey();
                return new ChatRoomDto(
                        dto.id(), peerName, dto.roomType(), peerAvatar,
                        dto.themeColor(), dto.createdBy(), dto.createdAt(), peerId,
                        preview, lastAt, senderId, senderName, lastType, lastStatus,
                        peerMaxDelivered, peerMaxRead, isMuted, pinnedAt, unreadCount, markedUnread,
                        2, List.of()
                );
            }
            List<RoomMemberEntity> gms = groupMembersByRoom.getOrDefault(room.getId(), List.of());
            List<GroupMemberAvatarDto> memberPreviews = gms.stream()
                    .filter(gm -> usersById.containsKey(gm.getUserId()))
                    .sorted(Comparator
                            .comparingInt((RoomMemberEntity gm) -> gm.getMemberRole() == MemberRole.OWNER ? 0 : 1)
                            .thenComparing(gm -> {
                                UserEntity u = usersById.get(gm.getUserId());
                                return u != null && u.getDisplayName() != null
                                        ? u.getDisplayName().toLowerCase(Locale.ROOT)
                                        : "";
                            }))
                    .limit(4)
                    .map(gm -> {
                        UserEntity u = usersById.get(gm.getUserId());
                        return new GroupMemberAvatarDto(u.getId(), u.getDisplayName(), u.getAvatarObjectKey());
                    })
                    .toList();
            return new ChatRoomDto(
                    dto.id(), dto.name(), dto.roomType(), dto.avatarObjectKey(),
                    dto.themeColor(), dto.createdBy(), dto.createdAt(), null,
                    preview, lastAt, senderId, senderName, lastType, lastStatus,
                    peerMaxDelivered, peerMaxRead, isMuted, pinnedAt, unreadCount, markedUnread,
                    gms.size(), memberPreviews
            );
        }).filter(Objects::nonNull).sorted(
                Comparator.comparing((ChatRoomDto d) -> d.pinnedAt() != null ? 0 : 1)
                        .thenComparing(ChatRoomDto::pinnedAt, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(
                                d -> d.lastMessageAt() != null ? d.lastMessageAt() : d.createdAt(),
                                Comparator.nullsLast(Comparator.reverseOrder())
                        )
        ).toList();
    }

    private static String formatMessagePreview(ChatMessageDocument doc) {
        if (doc == null) {
            return null;
        }
        MessageType type = doc.getMessageType();
        ModerationStatus status = doc.getModerationStatus();
        if (type == MessageType.IMAGE) {
            if (status == ModerationStatus.BLOCKED) {
                return "Ảnh đã bị ẩn do vi phạm";
            }
            if (status == ModerationStatus.PENDING || status == ModerationStatus.PREMOD_HOLD) {
                return "Đang kiểm duyệt một ảnh...";
            }
            return "Đã gửi một ảnh";
        }
        if (type == MessageType.VIDEO) {
            if (status == ModerationStatus.BLOCKED) {
                return "Video đã bị ẩn do vi phạm";
            }
            if (status == ModerationStatus.PENDING || status == ModerationStatus.PREMOD_HOLD) {
                return "Đang kiểm duyệt một video...";
            }
            return "Đã gửi một video";
        }
        String raw = doc.getTextContent();
        if (raw == null) {
            return "";
        }
        String normalized = raw.trim().replaceAll("\\s+", " ");
        if (normalized.length() > 60) {
            return normalized.substring(0, 60) + "...";
        }
        return normalized;
    }

    private static UUID parseUuidOrNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    /** Tạo phòng 1-1 (tôn trọng cài đặt chặn tin nhắn người lạ) hoặc phòng nhóm (chỉ thêm bạn ACCEPTED). */
    @Transactional
    public ChatRoomEntity createRoom(UUID creatorId, RoomType roomType, String name, List<UUID> memberIds) {
        if (roomType == RoomType.DIRECT) {
            if (memberIds == null || memberIds.size() != 1) {
                throw new ApiException(ErrorCode.ROOM_INVALID_MEMBERS, "Phòng chat 1-1 cần chọn đúng 1 người dùng.");
            }
            UUID targetId = memberIds.getFirst();
            if (targetId.equals(creatorId)) {
                throw new ApiException(ErrorCode.ROOM_INVALID_MEMBERS, "Không thể tự tạo cuộc trò chuyện với chính mình.");
            }
            var existing = chatRoomRepository.findDirectRoomBetween(creatorId, targetId, RoomType.DIRECT);
            if (existing.isPresent()) {
                ChatRoomEntity found = existing.get();
                roomMemberRepository.findByRoomIdAndUserId(found.getId(), creatorId).ifPresent(m -> {
                    boolean dirty = false;
                    if (m.getHiddenAt() != null) {
                        m.setHiddenAt(null);
                        dirty = true;
                    }
                    if (m.getFolderStatus() == FolderStatus.ARCHIVED) {
                        m.setFolderStatus(FolderStatus.INBOX);
                        dirty = true;
                    }
                    if (dirty) {
                        roomMemberRepository.save(m);
                    }
                });
                return found;
            }
            var friendship = friendshipRepository.findBetween(creatorId, targetId);
            boolean areFriends = friendship.isPresent() && friendship.get().getStatus() == FriendshipStatus.ACCEPTED;
            if (friendship.isPresent() && friendship.get().getStatus() == FriendshipStatus.BLOCKED) {
                throw new ApiException(ErrorCode.FRIEND_BLOCKED);
            }
            UserEntity target = userRepository.findById(targetId)
                    .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));
            if (!areFriends && !target.isAllowStrangerMessages()) {
                throw new ApiException(ErrorCode.USER_STRANGER_BLOCKED);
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
                    throw new ApiException(ErrorCode.ROOM_NON_FRIEND_MEMBER, "Chỉ có thể thêm bạn bè đã kết bạn vào nhóm.");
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
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_NOT_MEMBER));
    }

    /** Tôn trọng quyền riêng tư: không phát trạng thái Đang soạn tin với phòng REQUEST hoặc RESTRICTED. */
    @Transactional(readOnly = true)
    public boolean canBroadcastTyping(UUID roomId, UUID userId) {
        return roomMemberRepository.findByRoomIdAndUserId(roomId, userId)
                .map(m -> m.getFolderStatus() != FolderStatus.REQUEST && m.getFolderStatus() != FolderStatus.RESTRICTED)
                .orElse(false);
    }

    /** Cập nhật mốc Đã nhận đơn điệu (bỏ qua âm thầm với phòng REQUEST / RESTRICTED để giữ quyền riêng tư). */
    @Transactional
    public Optional<RoomMemberEntity> markDelivered(UUID roomId, UUID userId) {
        RoomMemberEntity member = assertRoomMember(roomId, userId);
        if (member.getFolderStatus() == FolderStatus.REQUEST || member.getFolderStatus() == FolderStatus.RESTRICTED) {
            return Optional.empty();
        }
        Instant now = Instant.now();
        if (member.getLastDeliveredAt() == null || now.isAfter(member.getLastDeliveredAt())) {
            member.setLastDeliveredAt(now);
        }
        return Optional.of(roomMemberRepository.save(member));
    }

    /** Cấp đường link presigned MinIO gắn Content-Disposition: attachment để tải thẳng tệp media. */
    @Transactional(readOnly = true)
    public MediaAccessFilterService.DownloadLink getMessageDownloadLink(UUID roomId, String messageId, UUID viewerId) {
        assertRoomMember(roomId, viewerId);
        ChatMessageDocument doc = chatMessageRepository.findById(messageId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_MESSAGE_NOT_FOUND));
        if (!roomId.toString().equals(doc.getRoomId())) {
            throw new ApiException(ErrorCode.ROOM_MESSAGE_NOT_FOUND);
        }
        UserEntity viewer = userRepository.findById(viewerId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));
        return mediaAccessFilterService.presignDownloadUrl(doc, viewer)
                .orElseThrow(() -> new ApiException(ErrorCode.MEDIA_UNAVAILABLE, "Phương tiện này không khả dụng để tải xuống."));
    }

    /** Cập nhật đồng thời mốc Đã nhận và Đã xem đơn điệu (bỏ qua âm thầm với phòng REQUEST / RESTRICTED). */
    @Transactional
    public Optional<RoomMemberEntity> markRead(UUID roomId, UUID userId) {
        RoomMemberEntity member = assertRoomMember(roomId, userId);
        if (member.getFolderStatus() == FolderStatus.REQUEST || member.getFolderStatus() == FolderStatus.RESTRICTED) {
            return Optional.empty();
        }
        Instant now = Instant.now();
        if (member.getLastDeliveredAt() == null || now.isAfter(member.getLastDeliveredAt())) {
            member.setLastDeliveredAt(now);
        }
        if (member.getLastReadAt() == null || now.isAfter(member.getLastReadAt())) {
            member.setLastReadAt(now);
        }
        member.setMarkedUnread(false);
        return Optional.of(roomMemberRepository.save(member));
    }

    /** Đánh dấu Đã nhận hàng loạt cho mọi phòng INBOX / ARCHIVED khi người dùng mở lại app / nối WebSocket. */
    @Transactional
    public List<RoomMemberEntity> markAllActiveRoomsDelivered(UUID userId) {
        List<RoomMemberEntity> targets = new ArrayList<>();
        List<RoomMemberEntity> inbox = roomMemberRepository.findByUserIdAndFolderStatus(userId, FolderStatus.INBOX);
        List<RoomMemberEntity> archived = roomMemberRepository.findByUserIdAndFolderStatus(userId, FolderStatus.ARCHIVED);
        if (inbox != null) targets.addAll(inbox);
        if (archived != null) targets.addAll(archived);
        if (targets.isEmpty()) {
            return List.of();
        }
        Instant now = Instant.now();
        for (RoomMemberEntity m : targets) {
            if (m.getLastDeliveredAt() == null || now.isAfter(m.getLastDeliveredAt())) {
                m.setLastDeliveredAt(now);
            }
        }
        return roomMemberRepository.saveAll(targets);
    }

    /** Dựng payload sự kiện RECEIPT_UPDATED dùng chung cho cả STOMP và REST (cho phép giá trị nullable). */
    public static Map<String, Object> buildReceiptEvent(RoomMemberEntity member) {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("eventType", "RECEIPT_UPDATED");
        event.put("roomId", member.getRoomId().toString());
        event.put("userId", member.getUserId().toString());
        event.put("lastDeliveredAt", member.getLastDeliveredAt() != null ? member.getLastDeliveredAt().toString() : null);
        event.put("lastReadAt", member.getLastReadAt() != null ? member.getLastReadAt().toString() : null);
        return event;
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
        RoomMemberEntity viewerMember = assertRoomMember(roomId, viewerId);
        UserEntity viewer = userRepository.findById(viewerId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));
        Instant clearedAt = viewerMember.getClearedAt();
        return chatMessageRepository.findByRoomIdOrderByCreatedAtDesc(roomId.toString(), PageRequest.of(0, size)).stream()
                .filter(doc -> clearedAt == null || (doc.getCreatedAt() != null && doc.getCreatedAt().isAfter(clearedAt)))
                .map(doc -> mediaAccessFilterService.toClientView(doc, viewer))
                .toList();
    }

    /** Lấy danh sách thành viên thật của phòng (Chủ phòng lên đầu, sau đó A→Z). */
    @Transactional(readOnly = true)
    public List<RoomMemberProfileDto> listRoomMembers(UUID roomId, UUID viewerId) {
        assertRoomMember(roomId, viewerId);
        List<RoomMemberEntity> memberships = roomMemberRepository.findByRoomId(roomId);
        if (memberships.isEmpty()) {
            return List.of();
        }
        Map<UUID, UserEntity> usersById = new HashMap<>();
        userRepository.findAllById(memberships.stream().map(RoomMemberEntity::getUserId).toList())
                .forEach(u -> usersById.put(u.getId(), u));

        return memberships.stream()
                .map(m -> {
                    UserEntity u = usersById.get(m.getUserId());
                    if (u == null) return null;
                    return new RoomMemberProfileDto(
                            u.getId(),
                            u.getUsername(),
                            u.getDisplayName(),
                            m.getNickname(),
                            u.getAvatarObjectKey(),
                            m.getMemberRole(),
                            m.getJoinedAt(),
                            m.getLastDeliveredAt(),
                            m.getLastReadAt()
                    );
                })
                .filter(Objects::nonNull)
                .sorted(Comparator
                        .comparingInt((RoomMemberProfileDto p) -> p.memberRole() == MemberRole.OWNER ? 0 : 1)
                        .thenComparing(p -> p.displayName().toLowerCase(Locale.ROOT)))
                .toList();
    }

    /** Thêm bạn bè ACCEPTED vào phòng GROUP (Kiểu 1: mọi thành viên nhóm đều có thể mời bạn của mình). */
    @Transactional
    public List<RoomMemberProfileDto> addGroupMembers(UUID roomId, UUID actorId, List<UUID> memberIds) {
        assertRoomMember(roomId, actorId);
        ChatRoomEntity room = chatRoomRepository.findById(roomId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_NOT_FOUND));
        if (room.getRoomType() != RoomType.GROUP) {
            throw new ApiException(ErrorCode.ROOM_GROUP_ONLY, "Chỉ có thể thêm thành viên vào phòng nhóm.");
        }
        if (memberIds == null || memberIds.isEmpty()) {
            throw new ApiException(ErrorCode.ROOM_INVALID_MEMBERS, "Vui lòng chọn ít nhất một bạn bè để thêm vào nhóm.");
        }

        Set<UUID> existingIds = new HashSet<>();
        for (RoomMemberEntity m : roomMemberRepository.findByRoomId(roomId)) {
            existingIds.add(m.getUserId());
        }

        Set<UUID> distinctTargets = new LinkedHashSet<>(memberIds);
        for (UUID uid : distinctTargets) {
            if (uid == null || uid.equals(actorId) || existingIds.contains(uid)) {
                continue;
            }
            userRepository.findById(uid)
                    .filter(UserEntity::isActive)
                    .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND, "Không tìm thấy người dùng được chọn."));

            var friendship = friendshipRepository.findBetween(actorId, uid);
            if (friendship.isEmpty() || friendship.get().getStatus() != FriendshipStatus.ACCEPTED) {
                throw new ApiException(ErrorCode.ROOM_NON_FRIEND_MEMBER, "Chỉ có thể thêm bạn bè đã kết bạn vào nhóm.");
            }

            RoomMemberEntity added = new RoomMemberEntity();
            added.setRoomId(roomId);
            added.setUserId(uid);
            added.setMemberRole(MemberRole.MEMBER);
            added.setFolderStatus(FolderStatus.INBOX);
            roomMemberRepository.save(added);
            existingIds.add(uid);
        }

        return listRoomMembers(roomId, actorId);
    }

    /** Mời thành viên ra khỏi phòng nhóm (chỉ Trưởng phòng OWNER, không tự xóa chính mình). */
    @Transactional
    public List<RoomMemberProfileDto> removeGroupMember(UUID roomId, UUID actorId, UUID targetUserId) {
        RoomMemberEntity actor = assertRoomMember(roomId, actorId);
        ChatRoomEntity room = chatRoomRepository.findById(roomId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_NOT_FOUND));
        if (room.getRoomType() != RoomType.GROUP) {
            throw new ApiException(ErrorCode.ROOM_GROUP_ONLY);
        }
        if (actor.getMemberRole() != MemberRole.OWNER) {
            throw new ApiException(ErrorCode.ROOM_OWNER_REQUIRED, "Chỉ Trưởng phòng mới có quyền mời thành viên ra khỏi nhóm.");
        }
        if (targetUserId == null || actorId.equals(targetUserId)) {
            throw new ApiException(ErrorCode.ROOM_INVALID_MEMBERS, "Bạn không thể tự xóa chính mình; hãy dùng chức năng Rời nhóm.");
        }
        RoomMemberEntity target = roomMemberRepository.findByRoomIdAndUserId(roomId, targetUserId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND, "Thành viên không còn trong nhóm."));
        roomMemberRepository.delete(target);
        return listRoomMembers(roomId, actorId);
    }

    /** Chuyển quyền Trưởng phòng cho một thành viên khác trong nhóm. */
    @Transactional
    public List<RoomMemberProfileDto> transferGroupOwner(UUID roomId, UUID actorId, UUID newOwnerId) {
        RoomMemberEntity actor = assertRoomMember(roomId, actorId);
        ChatRoomEntity room = chatRoomRepository.findById(roomId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_NOT_FOUND));
        if (room.getRoomType() != RoomType.GROUP) {
            throw new ApiException(ErrorCode.ROOM_GROUP_ONLY);
        }
        if (actor.getMemberRole() != MemberRole.OWNER) {
            throw new ApiException(ErrorCode.ROOM_OWNER_REQUIRED, "Chỉ Trưởng phòng mới có thể chuyển quyền.");
        }
        if (newOwnerId == null || actorId.equals(newOwnerId)) {
            throw new ApiException(ErrorCode.ROOM_INVALID_MEMBERS, "Vui lòng chọn một thành viên khác để chuyển quyền.");
        }
        RoomMemberEntity target = roomMemberRepository.findByRoomIdAndUserId(roomId, newOwnerId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND, "Thành viên không còn trong nhóm."));

        actor.setMemberRole(MemberRole.MEMBER);
        target.setMemberRole(MemberRole.OWNER);
        roomMemberRepository.save(actor);
        roomMemberRepository.save(target);
        return listRoomMembers(roomId, actorId);
    }

    /** Rời phòng nhóm thật; nếu Trưởng phòng rời đi thì tự động chuyển quyền cho thành viên vào nhóm sớm nhất. */
    @Transactional
    public void leaveGroup(UUID roomId, UUID actorId) {
        RoomMemberEntity actor = assertRoomMember(roomId, actorId);
        ChatRoomEntity room = chatRoomRepository.findById(roomId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_NOT_FOUND));
        if (room.getRoomType() != RoomType.GROUP) {
            throw new ApiException(ErrorCode.ROOM_GROUP_ONLY);
        }

        List<RoomMemberEntity> members = roomMemberRepository.findByRoomId(roomId);
        roomMemberRepository.delete(actor);

        if (actor.getMemberRole() == MemberRole.OWNER) {
            members.stream()
                    .filter(m -> !m.getUserId().equals(actorId))
                    .min(Comparator.comparing(RoomMemberEntity::getJoinedAt, Comparator.nullsLast(Comparator.naturalOrder())))
                    .ifPresent(nextOwner -> {
                        nextOwner.setMemberRole(MemberRole.OWNER);
                        roomMemberRepository.save(nextOwner);
                    });
        }
    }

    /** Cập nhật tên nhóm (chỉ GROUP) và/hoặc màu chủ đề đoạn chat. */
    @Transactional
    public ChatRoomDto updateRoomMetadata(UUID roomId, UUID actorId, String rawName, String rawThemeColor) {
        assertRoomMember(roomId, actorId);
        ChatRoomEntity room = chatRoomRepository.findById(roomId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_NOT_FOUND));

        if (rawName != null) {
            if (room.getRoomType() != RoomType.GROUP) {
                throw new ApiException(ErrorCode.ROOM_GROUP_ONLY, "Chỉ có thể đổi tên phòng nhóm.");
            }
            String clean = rawName.trim();
            if (clean.length() < 2 || clean.length() > 80) {
                throw new ApiException(ErrorCode.ROOM_INVALID_METADATA, "Tên nhóm phải từ 2 đến 80 ký tự.");
            }
            if (clean.contains("<") || clean.contains(">")) {
                throw new ApiException(ErrorCode.ROOM_INVALID_METADATA, "Tên nhóm không được chứa ký tự '<' hoặc '>'.");
            }
            room.setName(clean);
        }

        if (rawThemeColor != null && !rawThemeColor.isBlank()) {
            String hex = rawThemeColor.trim();
            if (!hex.matches("^#[0-9A-Fa-f]{6}$")) {
                throw new ApiException(ErrorCode.ROOM_INVALID_METADATA, "Mã màu chủ đề không hợp lệ.");
            }
            room.setThemeColor(hex);
        }

        ChatRoomEntity saved = chatRoomRepository.save(room);
        return toRoomDtoForViewer(saved, actorId);
    }

    /** Tải ảnh nhóm mới (qua kiểm duyệt AI đồng bộ đạt SAFE). */
    @Transactional
    public ChatRoomDto uploadGroupAvatar(UUID roomId, UUID actorId, MultipartFile file) {
        assertRoomMember(roomId, actorId);
        ChatRoomEntity room = chatRoomRepository.findById(roomId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_NOT_FOUND));
        if (room.getRoomType() != RoomType.GROUP) {
            throw new ApiException(ErrorCode.ROOM_GROUP_ONLY, "Chỉ có thể đặt ảnh cho phòng nhóm.");
        }
        AvatarService.ValidatedImage image = avatarService.validateAndModerate(file);
        String objectName = "room-avatars/" + roomId + "/" + UUID.randomUUID() + "." + image.extension();
        String fullKey = avatarService.putImageObject(objectName, image);

        String oldKey = room.getAvatarObjectKey();
        room.setAvatarObjectKey(fullKey);
        ChatRoomEntity saved = chatRoomRepository.save(room);
        avatarService.removeObjectSafely(oldKey, "/room-avatars/");
        return toRoomDtoForViewer(saved, actorId);
    }

    /** Xóa ảnh nhóm để quay về avatar ghép thành viên động. */
    @Transactional
    public ChatRoomDto deleteGroupAvatar(UUID roomId, UUID actorId) {
        assertRoomMember(roomId, actorId);
        ChatRoomEntity room = chatRoomRepository.findById(roomId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_NOT_FOUND));
        if (room.getRoomType() != RoomType.GROUP) {
            throw new ApiException(ErrorCode.ROOM_GROUP_ONLY);
        }
        String oldKey = room.getAvatarObjectKey();
        room.setAvatarObjectKey(null);
        ChatRoomEntity saved = chatRoomRepository.save(room);
        avatarService.removeObjectSafely(oldKey, "/room-avatars/");
        return toRoomDtoForViewer(saved, actorId);
    }

    /** Đọc byte ảnh nhóm SAFE từ MinIO. */
    public AvatarService.AvatarBinary loadGroupAvatar(UUID roomId) {
        ChatRoomEntity room = chatRoomRepository.findById(roomId)
                .orElseThrow(() -> new ApiException(ErrorCode.MEDIA_NOT_FOUND, "Không tìm thấy ảnh nhóm."));
        return avatarService.loadImageObject(room.getAvatarObjectKey());
    }

    /** Đặt hoặc xóa biệt danh của một thành viên trong đoạn chat. */
    @Transactional
    public List<RoomMemberProfileDto> updateMemberNickname(UUID roomId, UUID actorId, UUID targetUserId, String rawNickname) {
        assertRoomMember(roomId, actorId);
        RoomMemberEntity target = roomMemberRepository.findByRoomIdAndUserId(roomId, targetUserId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND, "Thành viên không còn trong đoạn chat."));
        String clean = rawNickname == null ? "" : rawNickname.trim();
        if (clean.isEmpty()) {
            target.setNickname(null);
        } else {
            if (clean.length() > 40) {
                throw new ApiException(ErrorCode.ROOM_INVALID_METADATA, "Biệt danh tối đa 40 ký tự.");
            }
            if (clean.contains("<") || clean.contains(">")) {
                throw new ApiException(ErrorCode.ROOM_INVALID_METADATA, "Biệt danh không được chứa ký tự '<' hoặc '>'.");
            }
            target.setNickname(clean);
        }
        roomMemberRepository.save(target);
        return listRoomMembers(roomId, actorId);
    }

    @Transactional
    public RoomMemberEntity updateMemberState(
            UUID roomId,
            UUID userId,
            FolderStatus folderStatus,
            Boolean isMuted,
            Boolean isPinned,
            Boolean markedUnread
    ) {
        RoomMemberEntity member = assertRoomMember(roomId, userId);
        if (folderStatus != null) {
            member.setFolderStatus(folderStatus);
            if (folderStatus == FolderStatus.RESTRICTED) {
                member.setMuted(true);
                member.setPinnedAt(null);
            } else if (folderStatus == FolderStatus.ARCHIVED) {
                member.setPinnedAt(null);
            }
        }
        if (isMuted != null) {
            member.setMuted(isMuted);
        }
        if (Boolean.TRUE.equals(isPinned)) {
            if (member.getPinnedAt() == null) {
                List<RoomMemberEntity> sameFolder = roomMemberRepository.findByUserIdAndFolderStatus(
                        userId, member.getFolderStatus()
                );
                long pinnedCount = sameFolder == null ? 0 : sameFolder.stream()
                        .filter(m -> m.getPinnedAt() != null && m.getHiddenAt() == null && !m.getRoomId().equals(roomId))
                        .count();
                if (pinnedCount >= 5) {
                    throw new ApiException(ErrorCode.ROOM_PIN_LIMIT_EXCEEDED);
                }
                member.setPinnedAt(Instant.now());
            }
        } else if (Boolean.FALSE.equals(isPinned)) {
            member.setPinnedAt(null);
        }
        if (Boolean.TRUE.equals(markedUnread)) {
            member.setMarkedUnread(true);
        } else if (Boolean.FALSE.equals(markedUnread)) {
            member.setMarkedUnread(false);
            Instant now = Instant.now();
            if (member.getLastDeliveredAt() == null || now.isAfter(member.getLastDeliveredAt())) {
                member.setLastDeliveredAt(now);
            }
            if (member.getLastReadAt() == null || now.isAfter(member.getLastReadAt())) {
                member.setLastReadAt(now);
            }
        }
        return roomMemberRepository.save(member);
    }

    /** Xóa đoạn chat ở phía người dùng hiện tại (ẩn khỏi cột trái & lọc lịch sử cũ, bảo toàn chứng cứ AI). */
    @Transactional
    public void clearRoomForUser(UUID roomId, UUID userId) {
        RoomMemberEntity member = assertRoomMember(roomId, userId);
        Instant now = Instant.now();
        member.setClearedAt(now);
        member.setHiddenAt(now);
        member.setLastReadAt(now);
        member.setMarkedUnread(false);
        member.setPinnedAt(null);
        roomMemberRepository.save(member);
    }

    /** Mở lại đoạn chat/nhóm đã ẩn sau khi xóa (giữ nguyên mốc clearedAt để không hiện lại tin nhắn cũ). */
    @Transactional
    public ChatRoomDto reopenRoomForUser(UUID roomId, UUID userId) {
        RoomMemberEntity member = assertRoomMember(roomId, userId);
        ChatRoomEntity room = chatRoomRepository.findById(roomId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_NOT_FOUND));
        member.setHiddenAt(null);
        if (member.getFolderStatus() == FolderStatus.ARCHIVED) {
            member.setFolderStatus(FolderStatus.INBOX);
        }
        roomMemberRepository.save(member);
        return toRoomDtoForViewer(room, userId);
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
