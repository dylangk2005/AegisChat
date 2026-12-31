package com.aegischat.room;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.aegischat.auth.AvatarService;
import com.aegischat.auth.UserRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.dto.RoomDtos.ChatRoomDto;
import com.aegischat.common.dto.RoomDtos.RoomMemberProfileDto;
import com.aegischat.common.entity.ChatRoomEntity;
import com.aegischat.common.entity.FriendshipEntity;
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
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;
import org.springframework.http.HttpStatus;

class RoomMembersServiceTest {

    private ChatRoomRepository chatRoomRepository;
    private RoomMemberRepository roomMemberRepository;
    private ChatMessageRepository chatMessageRepository;
    private FriendshipRepository friendshipRepository;
    private UserRepository userRepository;
    private MediaAccessFilterService mediaAccessFilterService;
    private AvatarService avatarService;
    private RoomService service;

    private final UUID groupId = UUID.fromString("22222222-2222-4222-8222-000000000001");
    private final UUID directId = UUID.fromString("22222222-2222-4222-8222-000000000002");
    private final UUID haiId = UUID.fromString("11111111-1111-4111-8111-000000000003");
    private final UUID tamId = UUID.fromString("11111111-1111-4111-8111-000000000004");
    private final UUID linhId = UUID.fromString("11111111-1111-4111-8111-000000000007");
    private final UUID newFriendId = UUID.fromString("11111111-1111-4111-8111-000000000009");

    @BeforeEach
    void setUp() {
        chatRoomRepository = mock(ChatRoomRepository.class);
        roomMemberRepository = mock(RoomMemberRepository.class);
        friendshipRepository = mock(FriendshipRepository.class);
        userRepository = mock(UserRepository.class);
        chatMessageRepository = mock(ChatMessageRepository.class);
        mediaAccessFilterService = mock(MediaAccessFilterService.class);
        avatarService = mock(AvatarService.class);
        RoomMapper roomMapper = Mappers.getMapper(RoomMapper.class);

        service = new RoomService(
                chatRoomRepository, roomMemberRepository, chatMessageRepository,
                friendshipRepository, userRepository, mediaAccessFilterService, avatarService, roomMapper
        );
    }

    @Test
    void listRoomMembers_nonMemberGetsForbidden() {
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, linhId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.listRoomMembers(groupId, linhId))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void listRoomMembers_sortsOwnerBeforeMember() {
        RoomMemberEntity memberTam = member(groupId, tamId, MemberRole.MEMBER);
        RoomMemberEntity ownerHai = member(groupId, haiId, MemberRole.OWNER);
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, tamId)).thenReturn(Optional.of(memberTam));
        when(roomMemberRepository.findByRoomId(groupId)).thenReturn(List.of(memberTam, ownerHai));
        when(userRepository.findAllById(any())).thenReturn(List.of(
                user(tamId, "tam", "An Tâm"),
                user(haiId, "hai", "Phạm Đình Hải")
        ));

        List<RoomMemberProfileDto> result = service.listRoomMembers(groupId, tamId);
        assertThat(result).extracting(RoomMemberProfileDto::username).containsExactly("hai", "tam");
        assertThat(result.getFirst().memberRole()).isEqualTo(MemberRole.OWNER);
    }

    @Test
    void addGroupMembers_rejectsDirectRoom() {
        when(roomMemberRepository.findByRoomIdAndUserId(directId, haiId))
                .thenReturn(Optional.of(member(directId, haiId, MemberRole.MEMBER)));
        when(chatRoomRepository.findById(directId))
                .thenReturn(Optional.of(ChatRoomEntity.builder().id(directId).roomType(RoomType.DIRECT).build()));

        assertThatThrownBy(() -> service.addGroupMembers(directId, haiId, List.of(newFriendId)))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void addGroupMembers_rejectsNonFriendAndSkipsExistingMember() {
        RoomMemberEntity ownerHai = member(groupId, haiId, MemberRole.OWNER);
        RoomMemberEntity memberTam = member(groupId, tamId, MemberRole.MEMBER);
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, haiId)).thenReturn(Optional.of(ownerHai));
        when(chatRoomRepository.findById(groupId))
                .thenReturn(Optional.of(ChatRoomEntity.builder().id(groupId).roomType(RoomType.GROUP).build()));
        when(roomMemberRepository.findByRoomId(groupId)).thenReturn(List.of(ownerHai, memberTam));
        when(userRepository.findById(linhId)).thenReturn(Optional.of(user(linhId, "linh_ngo", "Ngô Khánh Linh")));
        when(friendshipRepository.findBetween(haiId, linhId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.addGroupMembers(groupId, haiId, List.of(linhId)))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.FORBIDDEN);

        // Skipping already-in-group member is idempotent and does not save
        service.addGroupMembers(groupId, haiId, List.of(tamId));
        verify(roomMemberRepository, never()).save(any(RoomMemberEntity.class));
    }

    @Test
    void addGroupMembers_addsAcceptedFriendSuccessfully() {
        RoomMemberEntity memberTam = member(groupId, tamId, MemberRole.MEMBER);
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, tamId)).thenReturn(Optional.of(memberTam));
        when(chatRoomRepository.findById(groupId))
                .thenReturn(Optional.of(ChatRoomEntity.builder().id(groupId).roomType(RoomType.GROUP).build()));
        when(roomMemberRepository.findByRoomId(groupId)).thenReturn(List.of(memberTam));
        when(userRepository.findById(newFriendId)).thenReturn(Optional.of(user(newFriendId, "ban_moi", "Bạn Mới")));
        when(friendshipRepository.findBetween(tamId, newFriendId)).thenReturn(Optional.of(
                FriendshipEntity.builder().requesterId(tamId).addresseeId(newFriendId).status(FriendshipStatus.ACCEPTED).build()
        ));
        when(userRepository.findAllById(any())).thenReturn(List.of(user(tamId, "tam", "Nguyễn Hoài Tâm")));

        service.addGroupMembers(groupId, tamId, List.of(newFriendId));
        verify(roomMemberRepository).save(any(RoomMemberEntity.class));
    }

    @Test
    void removeGroupMember_enforcesOwnerAndBlocksSelfKick() {
        RoomMemberEntity memberTam = member(groupId, tamId, MemberRole.MEMBER);
        RoomMemberEntity ownerHai = member(groupId, haiId, MemberRole.OWNER);
        when(chatRoomRepository.findById(groupId))
                .thenReturn(Optional.of(ChatRoomEntity.builder().id(groupId).roomType(RoomType.GROUP).build()));
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, tamId)).thenReturn(Optional.of(memberTam));
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, haiId)).thenReturn(Optional.of(ownerHai));

        // Member cannot kick
        assertThatThrownBy(() -> service.removeGroupMember(groupId, tamId, haiId))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.FORBIDDEN);

        // Owner cannot kick self
        assertThatThrownBy(() -> service.removeGroupMember(groupId, haiId, haiId))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        // Owner kicks member cleanly
        when(roomMemberRepository.findByRoomId(groupId)).thenReturn(List.of(ownerHai));
        when(userRepository.findAllById(any())).thenReturn(List.of(user(haiId, "hai", "Phạm Đình Hải")));
        service.removeGroupMember(groupId, haiId, tamId);
        verify(roomMemberRepository).delete(memberTam);
    }

    @Test
    void transferGroupOwner_enforcesOwnerAndSwapsRoles() {
        RoomMemberEntity memberTam = member(groupId, tamId, MemberRole.MEMBER);
        RoomMemberEntity ownerHai = member(groupId, haiId, MemberRole.OWNER);
        when(chatRoomRepository.findById(groupId))
                .thenReturn(Optional.of(ChatRoomEntity.builder().id(groupId).roomType(RoomType.GROUP).build()));
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, tamId)).thenReturn(Optional.of(memberTam));
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, haiId)).thenReturn(Optional.of(ownerHai));

        assertThatThrownBy(() -> service.transferGroupOwner(groupId, tamId, haiId))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.FORBIDDEN);

        when(roomMemberRepository.findByRoomId(groupId)).thenReturn(List.of(ownerHai, memberTam));
        when(userRepository.findAllById(any())).thenReturn(List.of(
                user(haiId, "hai", "Phạm Đình Hải"),
                user(tamId, "tam", "Nguyễn Hoài Tâm")
        ));
        List<RoomMemberProfileDto> updated = service.transferGroupOwner(groupId, haiId, tamId);
        assertThat(ownerHai.getMemberRole()).isEqualTo(MemberRole.MEMBER);
        assertThat(memberTam.getMemberRole()).isEqualTo(MemberRole.OWNER);
        assertThat(updated.getFirst().username()).isEqualTo("tam");
    }

    @Test
    void leaveGroup_ownerLeavingPromotesEarliestJoinedMember() {
        RoomMemberEntity ownerHai = RoomMemberEntity.builder()
                .roomId(groupId).userId(haiId).memberRole(MemberRole.OWNER)
                .joinedAt(Instant.parse("2026-12-01T00:00:00Z")).build();
        RoomMemberEntity earlyTam = RoomMemberEntity.builder()
                .roomId(groupId).userId(tamId).memberRole(MemberRole.MEMBER)
                .joinedAt(Instant.parse("2026-12-02T00:00:00Z")).build();
        RoomMemberEntity lateLinh = RoomMemberEntity.builder()
                .roomId(groupId).userId(linhId).memberRole(MemberRole.MEMBER)
                .joinedAt(Instant.parse("2026-12-05T00:00:00Z")).build();

        when(chatRoomRepository.findById(groupId))
                .thenReturn(Optional.of(ChatRoomEntity.builder().id(groupId).roomType(RoomType.GROUP).build()));
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, haiId)).thenReturn(Optional.of(ownerHai));
        when(roomMemberRepository.findByRoomId(groupId)).thenReturn(List.of(ownerHai, lateLinh, earlyTam));

        service.leaveGroup(groupId, haiId);
        verify(roomMemberRepository).delete(ownerHai);
        assertThat(earlyTam.getMemberRole()).isEqualTo(MemberRole.OWNER);
        assertThat(lateLinh.getMemberRole()).isEqualTo(MemberRole.MEMBER);
        verify(roomMemberRepository).save(earlyTam);
    }

    @Test
    void updateRoomMetadata_validatesNameAndThemeAndPersists() {
        ChatRoomEntity group = ChatRoomEntity.builder().id(groupId).roomType(RoomType.GROUP).name("Old").themeColor("#2563EB").build();
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, haiId)).thenReturn(Optional.of(member(groupId, haiId, MemberRole.OWNER)));
        when(chatRoomRepository.findById(groupId)).thenReturn(Optional.of(group));
        when(chatRoomRepository.save(any(ChatRoomEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        assertThatThrownBy(() -> service.updateRoomMetadata(groupId, haiId, "<b>bad</b>", null))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThatThrownBy(() -> service.updateRoomMetadata(groupId, haiId, null, "not-a-color"))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        var updated = service.updateRoomMetadata(groupId, haiId, "Nhóm Mới", "#0D9488");
        assertThat(updated.name()).isEqualTo("Nhóm Mới");
        assertThat(updated.themeColor()).isEqualTo("#0D9488");
    }

    @Test
    void updateMemberNickname_setsAndClearsNickname() {
        RoomMemberEntity memberTam = member(groupId, tamId, MemberRole.MEMBER);
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, haiId)).thenReturn(Optional.of(member(groupId, haiId, MemberRole.OWNER)));
        when(roomMemberRepository.findByRoomIdAndUserId(groupId, tamId)).thenReturn(Optional.of(memberTam));
        when(roomMemberRepository.findByRoomId(groupId)).thenReturn(List.of(memberTam));
        when(userRepository.findAllById(any())).thenReturn(List.of(user(tamId, "tam", "Nguyễn Hoài Tâm")));

        var setRes = service.updateMemberNickname(groupId, haiId, tamId, "Tâm Vision");
        assertThat(setRes.getFirst().nickname()).isEqualTo("Tâm Vision");

        var clearRes = service.updateMemberNickname(groupId, haiId, tamId, "   ");
        assertThat(clearRes.getFirst().nickname()).isNull();
    }

    @Test
    void listRoomDtos_enrichesLatestPreviewsRespectsNicknameAndModerationStatus() {
        UUID roomImgId = UUID.fromString("22222222-2222-4222-8222-000000000003");
        UUID roomVidId = UUID.fromString("22222222-2222-4222-8222-000000000004");

        ChatRoomEntity group = ChatRoomEntity.builder()
                .id(groupId).roomType(RoomType.GROUP).name("Nhóm")
                .createdAt(Instant.parse("2026-12-20T10:00:00Z")).build();
        ChatRoomEntity roomImg = ChatRoomEntity.builder()
                .id(roomImgId).roomType(RoomType.DIRECT)
                .createdAt(Instant.parse("2026-12-21T10:00:00Z")).build();
        ChatRoomEntity roomVid = ChatRoomEntity.builder()
                .id(roomVidId).roomType(RoomType.DIRECT)
                .createdAt(Instant.parse("2026-12-22T10:00:00Z")).build();

        RoomMemberEntity mGroupHai = member(groupId, haiId, MemberRole.OWNER);
        RoomMemberEntity mGroupTam = member(groupId, tamId, MemberRole.MEMBER);
        mGroupTam.setNickname("Tâm Bé");
        RoomMemberEntity mImgHai = member(roomImgId, haiId, MemberRole.MEMBER);
        RoomMemberEntity mImgTam = member(roomImgId, tamId, MemberRole.MEMBER);
        RoomMemberEntity mVidHai = member(roomVidId, haiId, MemberRole.MEMBER);
        RoomMemberEntity mVidLinh = member(roomVidId, linhId, MemberRole.MEMBER);

        when(roomMemberRepository.findByUserIdAndFolderStatus(haiId, FolderStatus.INBOX))
                .thenReturn(List.of(mGroupHai, mImgHai, mVidHai));
        when(chatRoomRepository.findAllById(any()))
                .thenReturn(List.of(group, roomImg, roomVid));
        when(roomMemberRepository.findByRoomIdIn(any()))
                .thenReturn(List.of(mGroupHai, mGroupTam, mImgHai, mImgTam, mVidHai, mVidLinh));
        when(userRepository.findAllById(any())).thenReturn(List.of(
                user(tamId, "tam", "Nguyễn Hoài Tâm"),
                user(linhId, "linh", "Ngô Khánh Linh")
        ));

        ChatMessageDocument groupDoc = ChatMessageDocument.builder()
                .id("m1").roomId(groupId.toString()).senderId(tamId.toString())
                .messageType(MessageType.TEXT).moderationStatus(ModerationStatus.SAFE)
                .textContent("  Xin chào   mọi người  nhé   ")
                .createdAt(Instant.parse("2026-12-26T15:00:00Z")).build();
        ChatMessageDocument imgDoc = ChatMessageDocument.builder()
                .id("m2").roomId(roomImgId.toString()).senderId(tamId.toString())
                .messageType(MessageType.IMAGE).moderationStatus(ModerationStatus.PREMOD_HOLD)
                .createdAt(Instant.parse("2026-12-26T14:00:00Z")).build();
        ChatMessageDocument vidDoc = ChatMessageDocument.builder()
                .id("m3").roomId(roomVidId.toString()).senderId(linhId.toString())
                .messageType(MessageType.VIDEO).moderationStatus(ModerationStatus.BLOCKED)
                .createdAt(Instant.parse("2026-12-26T16:00:00Z")).build();
        when(chatMessageRepository.findLatestMessagesByRoomIds(any()))
                .thenReturn(List.of(groupDoc, imgDoc, vidDoc));

        List<ChatRoomDto> result = service.listRoomDtos(haiId, FolderStatus.INBOX);
        assertThat(result).extracting(ChatRoomDto::id).containsExactly(roomVidId, groupId, roomImgId);
        assertThat(result.get(0).lastMessagePreview()).isEqualTo("Video đã bị ẩn do vi phạm");
        assertThat(result.get(1).lastMessagePreview()).isEqualTo("Xin chào mọi người nhé");
        assertThat(result.get(1).lastMessageSenderName()).isEqualTo("Tâm Bé");
        assertThat(result.get(2).lastMessagePreview()).isEqualTo("Đang kiểm duyệt một ảnh...");
    }

    @Test
    void listRoomDtos_sortsByLastMessageAtDescFallingBackToCreatedAtAndSafeMediaPreview() {
        ChatRoomEntity emptyNew = ChatRoomEntity.builder()
                .id(directId).roomType(RoomType.DIRECT)
                .createdAt(Instant.parse("2026-12-26T10:00:00Z")).build();
        ChatRoomEntity withSafeImg = ChatRoomEntity.builder()
                .id(groupId).roomType(RoomType.GROUP).name("A")
                .createdAt(Instant.parse("2026-12-20T10:00:00Z")).build();

        when(roomMemberRepository.findByUserIdAndFolderStatus(haiId, FolderStatus.INBOX))
                .thenReturn(List.of(member(directId, haiId, MemberRole.MEMBER), member(groupId, haiId, MemberRole.OWNER)));
        when(chatRoomRepository.findAllById(any())).thenReturn(List.of(emptyNew, withSafeImg));
        when(roomMemberRepository.findByRoomIdIn(any())).thenReturn(List.of(
                member(directId, haiId, MemberRole.MEMBER),
                member(directId, tamId, MemberRole.MEMBER),
                member(groupId, haiId, MemberRole.OWNER)
        ));
        when(userRepository.findAllById(any())).thenReturn(List.of(user(tamId, "tam", "Nguyễn Hoài Tâm")));
        when(chatMessageRepository.findLatestMessagesByRoomIds(any())).thenReturn(List.of(
                ChatMessageDocument.builder()
                        .id("m4").roomId(groupId.toString()).senderId(tamId.toString())
                        .messageType(MessageType.IMAGE).moderationStatus(ModerationStatus.SAFE)
                        .createdAt(Instant.parse("2026-12-26T12:00:00Z")).build()
        ));

        List<ChatRoomDto> result = service.listRoomDtos(haiId, FolderStatus.INBOX);
        assertThat(result).extracting(ChatRoomDto::id).containsExactly(groupId, directId);
        assertThat(result.get(0).lastMessagePreview()).isEqualTo("Đã gửi một ảnh");
        assertThat(result.get(1).lastMessagePreview()).isNull();
        assertThat(result.get(1).lastMessageAt()).isNull();
    }

    @Test
    void receiptHelpers_respectRequestAndRestrictedPrivacy() {
        RoomMemberEntity inboxMember = member(directId, haiId, MemberRole.MEMBER);
        inboxMember.setFolderStatus(FolderStatus.INBOX);
        RoomMemberEntity requestMember = member(directId, haiId, MemberRole.MEMBER);
        requestMember.setFolderStatus(FolderStatus.REQUEST);
        RoomMemberEntity restrictedMember = member(directId, haiId, MemberRole.MEMBER);
        restrictedMember.setFolderStatus(FolderStatus.RESTRICTED);

        when(roomMemberRepository.save(any(RoomMemberEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        when(roomMemberRepository.findByRoomIdAndUserId(directId, haiId)).thenReturn(Optional.of(inboxMember));
        assertThat(service.canBroadcastTyping(directId, haiId)).isTrue();
        var delivered = service.markDelivered(directId, haiId);
        assertThat(delivered).isPresent();
        assertThat(delivered.get().getLastDeliveredAt()).isNotNull();
        assertThat(delivered.get().getLastReadAt()).isNull();
        var read = service.markRead(directId, haiId);
        assertThat(read).isPresent();
        assertThat(read.get().getLastReadAt()).isNotNull();

        when(roomMemberRepository.findByRoomIdAndUserId(directId, haiId)).thenReturn(Optional.of(requestMember));
        assertThat(service.canBroadcastTyping(directId, haiId)).isFalse();
        assertThat(service.markDelivered(directId, haiId)).isEmpty();
        assertThat(service.markRead(directId, haiId)).isEmpty();

        when(roomMemberRepository.findByRoomIdAndUserId(directId, haiId)).thenReturn(Optional.of(restrictedMember));
        assertThat(service.canBroadcastTyping(directId, haiId)).isFalse();
        assertThat(service.markDelivered(directId, haiId)).isEmpty();
        assertThat(service.markRead(directId, haiId)).isEmpty();
    }

    @Test
    void listRoomDtos_computesPeerMaxDeliveredAndReadExcludingViewer() {
        Instant haiRead = Instant.parse("2026-12-26T16:50:00Z");
        Instant tamDel = Instant.parse("2026-12-26T16:20:00Z");
        Instant tamRead = Instant.parse("2026-12-26T16:15:00Z");
        Instant linhDel = Instant.parse("2026-12-26T16:10:00Z");

        RoomMemberEntity mHai = member(groupId, haiId, MemberRole.OWNER);
        mHai.setLastDeliveredAt(haiRead);
        mHai.setLastReadAt(haiRead);
        RoomMemberEntity mTam = member(groupId, tamId, MemberRole.MEMBER);
        mTam.setLastDeliveredAt(tamDel);
        mTam.setLastReadAt(tamRead);
        RoomMemberEntity mLinh = member(groupId, linhId, MemberRole.MEMBER);
        mLinh.setLastDeliveredAt(linhDel);

        ChatRoomEntity group = ChatRoomEntity.builder()
                .id(groupId).roomType(RoomType.GROUP).name("G")
                .createdAt(Instant.parse("2026-12-20T10:00:00Z")).build();
        when(roomMemberRepository.findByUserIdAndFolderStatus(haiId, FolderStatus.INBOX)).thenReturn(List.of(mHai));
        when(chatRoomRepository.findAllById(any())).thenReturn(List.of(group));
        when(roomMemberRepository.findByRoomIdIn(any())).thenReturn(List.of(mHai, mTam, mLinh));
        when(chatMessageRepository.findLatestMessagesByRoomIds(any())).thenReturn(List.of());

        List<ChatRoomDto> result = service.listRoomDtos(haiId, FolderStatus.INBOX);
        assertThat(result).hasSize(1);
        assertThat(result.getFirst().peerMaxDeliveredAt()).isEqualTo(tamDel);
        assertThat(result.getFirst().peerMaxReadAt()).isEqualTo(tamRead);
    }

    @Test
    void updateMemberState_pinsEnforcesMaxFiveAndUnpins() {
        RoomMemberEntity target = member(directId, haiId, MemberRole.MEMBER);
        target.setFolderStatus(FolderStatus.INBOX);
        when(roomMemberRepository.findByRoomIdAndUserId(directId, haiId)).thenReturn(Optional.of(target));
        when(roomMemberRepository.save(any(RoomMemberEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        List<RoomMemberEntity> fivePinned = new java.util.ArrayList<>();
        for (int i = 0; i < 5; i++) {
            RoomMemberEntity pm = member(UUID.randomUUID(), haiId, MemberRole.MEMBER);
            pm.setFolderStatus(FolderStatus.INBOX);
            pm.setPinnedAt(Instant.now());
            fivePinned.add(pm);
        }
        when(roomMemberRepository.findByUserIdAndFolderStatus(haiId, FolderStatus.INBOX)).thenReturn(fivePinned);

        assertThatThrownBy(() -> service.updateMemberState(directId, haiId, null, null, true, null))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        fivePinned.removeLast();
        var pinned = service.updateMemberState(directId, haiId, null, true, true, null);
        assertThat(pinned.getPinnedAt()).isNotNull();
        assertThat(pinned.isMuted()).isTrue();

        var unpinned = service.updateMemberState(directId, haiId, null, false, false, null);
        assertThat(unpinned.getPinnedAt()).isNull();
        assertThat(unpinned.isMuted()).isFalse();
    }

    @Test
    void listRoomDtos_computesUnreadCountAndRespectsMarkedUnread() {
        UUID readRoomId = UUID.fromString("22222222-2222-4222-8222-000000000020");
        UUID unreadRoomId = UUID.fromString("22222222-2222-4222-8222-000000000021");

        RoomMemberEntity mRead = member(readRoomId, haiId, MemberRole.MEMBER);
        mRead.setLastReadAt(Instant.parse("2026-12-26T16:00:00Z"));
        mRead.setMarkedUnread(true);
        RoomMemberEntity mUnread = member(unreadRoomId, haiId, MemberRole.MEMBER);
        mUnread.setLastReadAt(Instant.parse("2026-12-26T12:00:00Z"));

        ChatRoomEntity rRead = ChatRoomEntity.builder().id(readRoomId).roomType(RoomType.GROUP).name("Read")
                .createdAt(Instant.parse("2026-12-20T09:00:00Z")).build();
        ChatRoomEntity rUnread = ChatRoomEntity.builder().id(unreadRoomId).roomType(RoomType.GROUP).name("Unread")
                .createdAt(Instant.parse("2026-12-20T10:00:00Z")).build();

        when(roomMemberRepository.findByUserIdAndFolderStatus(haiId, FolderStatus.INBOX)).thenReturn(List.of(mRead, mUnread));
        when(chatRoomRepository.findAllById(any())).thenReturn(List.of(rRead, rUnread));
        when(roomMemberRepository.findByRoomIdIn(any())).thenReturn(List.of(mRead, mUnread));

        ChatMessageDocument readDoc = ChatMessageDocument.builder()
                .id("u1").roomId(readRoomId.toString()).senderId(tamId.toString())
                .messageType(MessageType.TEXT).moderationStatus(ModerationStatus.SAFE)
                .textContent("Seen").createdAt(Instant.parse("2026-12-26T15:00:00Z")).build();
        ChatMessageDocument unreadDoc = ChatMessageDocument.builder()
                .id("u2").roomId(unreadRoomId.toString()).senderId(tamId.toString())
                .messageType(MessageType.TEXT).moderationStatus(ModerationStatus.SAFE)
                .textContent("New").createdAt(Instant.parse("2026-12-26T16:30:00Z")).build();
        when(chatMessageRepository.findLatestMessagesByRoomIds(any())).thenReturn(List.of(readDoc, unreadDoc));
        when(chatMessageRepository.countByRoomIdAndSenderIdNotAndCreatedAtAfter(
                unreadRoomId.toString(), haiId.toString(), Instant.parse("2026-12-26T12:00:00Z")
        )).thenReturn(4L);

        List<ChatRoomDto> result = service.listRoomDtos(haiId, FolderStatus.INBOX);
        assertThat(result).extracting(ChatRoomDto::id).containsExactly(unreadRoomId, readRoomId);
        assertThat(result.get(0).unreadCount()).isEqualTo(4);
        assertThat(result.get(0).markedUnread()).isFalse();
        assertThat(result.get(1).unreadCount()).isZero();
        assertThat(result.get(1).markedUnread()).isTrue();
    }

    @Test
    void markUnreadAndMarkRead_persistsAndAdvancesLastReadAt() {
        RoomMemberEntity m = member(directId, haiId, MemberRole.MEMBER);
        m.setFolderStatus(FolderStatus.INBOX);
        when(roomMemberRepository.findByRoomIdAndUserId(directId, haiId)).thenReturn(Optional.of(m));
        when(roomMemberRepository.save(any(RoomMemberEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        var marked = service.updateMemberState(directId, haiId, null, null, null, true);
        assertThat(marked.isMarkedUnread()).isTrue();

        var cleared = service.updateMemberState(directId, haiId, null, null, null, false);
        assertThat(cleared.isMarkedUnread()).isFalse();
        assertThat(cleared.getLastReadAt()).isNotNull();

        m.setMarkedUnread(true);
        var readRes = service.markRead(directId, haiId);
        assertThat(readRes).isPresent();
        assertThat(readRes.get().isMarkedUnread()).isFalse();
    }

    @Test
    void listMutualGroups_returnsSharedGroupsAndEmptyForSelf() {
        assertThat(service.listMutualGroups(haiId, haiId)).isEmpty();

        ChatRoomEntity sharedGroup = ChatRoomEntity.builder()
                .id(groupId).roomType(RoomType.GROUP).name("Đồ án AegisChat")
                .createdAt(Instant.parse("2026-12-20T10:00:00Z")).build();
        when(chatRoomRepository.findMutualGroupRooms(haiId, tamId)).thenReturn(List.of(sharedGroup));
        when(roomMemberRepository.findByRoomIdIn(any())).thenReturn(List.of(
                member(groupId, haiId, MemberRole.OWNER),
                member(groupId, tamId, MemberRole.MEMBER)
        ));
        when(chatMessageRepository.findLatestMessagesByRoomIds(any())).thenReturn(List.of());

        List<ChatRoomDto> mutual = service.listMutualGroups(haiId, tamId);
        assertThat(mutual).hasSize(1);
        assertThat(mutual.getFirst().name()).isEqualTo("Đồ án AegisChat");
    }

    @Test
    void listRoomDtos_populatesGroupMemberCountAndOwnerFirstPreviewsMaxFour() {
        UUID u1 = UUID.fromString("11111111-1111-4111-8111-000000000101");
        UUID u2 = UUID.fromString("11111111-1111-4111-8111-000000000102");
        UUID u3 = UUID.fromString("11111111-1111-4111-8111-000000000103");
        UUID u4 = UUID.fromString("11111111-1111-4111-8111-000000000104");
        UUID u5 = UUID.fromString("11111111-1111-4111-8111-000000000105");

        RoomMemberEntity mOwner = member(groupId, u5, MemberRole.OWNER);
        List<RoomMemberEntity> all = List.of(
                member(groupId, u1, MemberRole.MEMBER),
                member(groupId, u2, MemberRole.MEMBER),
                member(groupId, u3, MemberRole.MEMBER),
                member(groupId, u4, MemberRole.MEMBER),
                mOwner
        );

        ChatRoomEntity g = ChatRoomEntity.builder().id(groupId).roomType(RoomType.GROUP).name("Big Group")
                .createdAt(Instant.parse("2026-12-20T10:00:00Z")).build();
        when(roomMemberRepository.findByUserIdAndFolderStatus(u5, FolderStatus.INBOX)).thenReturn(List.of(mOwner));
        when(chatRoomRepository.findAllById(any())).thenReturn(List.of(g));
        when(roomMemberRepository.findByRoomIdIn(any())).thenReturn(all);
        when(chatMessageRepository.findLatestMessagesByRoomIds(any())).thenReturn(List.of());
        when(userRepository.findAllById(any())).thenReturn(List.of(
                user(u1, "u1", "Anh"),
                user(u2, "u2", "Bình"),
                user(u3, "u3", "Chi"),
                user(u4, "u4", "Dũng"),
                user(u5, "u5", "Zed Owner")
        ));

        List<ChatRoomDto> result = service.listRoomDtos(u5, FolderStatus.INBOX);
        assertThat(result).hasSize(1);
        assertThat(result.getFirst().memberCount()).isEqualTo(5);
        assertThat(result.getFirst().memberPreviews()).hasSize(4);
        assertThat(result.getFirst().memberPreviews().getFirst().displayName()).isEqualTo("Zed Owner");
    }

    @Test
    void listRoomDtos_placesPinnedRoomsFirstAndHidesClearedUntilNewMessage() {
        UUID pinnedOldId = UUID.fromString("22222222-2222-4222-8222-000000000010");
        UUID clearedId = UUID.fromString("22222222-2222-4222-8222-000000000011");

        RoomMemberEntity mNew = member(directId, haiId, MemberRole.MEMBER);
        RoomMemberEntity mPinned = member(pinnedOldId, haiId, MemberRole.MEMBER);
        mPinned.setPinnedAt(Instant.parse("2026-12-26T08:00:00Z"));
        RoomMemberEntity mCleared = member(clearedId, haiId, MemberRole.MEMBER);
        mCleared.setClearedAt(Instant.parse("2026-12-26T12:00:00Z"));
        mCleared.setHiddenAt(Instant.parse("2026-12-26T12:00:00Z"));

        ChatRoomEntity rNew = ChatRoomEntity.builder().id(directId).roomType(RoomType.GROUP).name("New")
                .createdAt(Instant.parse("2026-12-26T15:00:00Z")).build();
        ChatRoomEntity rPinned = ChatRoomEntity.builder().id(pinnedOldId).roomType(RoomType.GROUP).name("Pinned")
                .createdAt(Instant.parse("2026-12-20T09:00:00Z")).build();
        ChatRoomEntity rCleared = ChatRoomEntity.builder().id(clearedId).roomType(RoomType.GROUP).name("Cleared")
                .createdAt(Instant.parse("2026-12-25T09:00:00Z")).build();

        when(roomMemberRepository.findByUserIdAndFolderStatus(haiId, FolderStatus.INBOX))
                .thenReturn(List.of(mNew, mPinned, mCleared));
        when(chatRoomRepository.findAllById(any())).thenReturn(List.of(rNew, rPinned, rCleared));
        when(roomMemberRepository.findByRoomIdIn(any())).thenReturn(List.of(mNew, mPinned, mCleared));

        ChatMessageDocument oldClearedDoc = ChatMessageDocument.builder()
                .id("c1").roomId(clearedId.toString()).senderId(tamId.toString())
                .messageType(MessageType.TEXT).moderationStatus(ModerationStatus.SAFE)
                .textContent("Old").createdAt(Instant.parse("2026-12-26T11:00:00Z")).build();
        when(chatMessageRepository.findLatestMessagesByRoomIds(any())).thenReturn(List.of(oldClearedDoc));

        List<ChatRoomDto> hiddenRes = service.listRoomDtos(haiId, FolderStatus.INBOX);
        assertThat(hiddenRes).extracting(ChatRoomDto::id).containsExactly(pinnedOldId, directId);

        ChatMessageDocument newerDoc = ChatMessageDocument.builder()
                .id("c2").roomId(clearedId.toString()).senderId(tamId.toString())
                .messageType(MessageType.TEXT).moderationStatus(ModerationStatus.SAFE)
                .textContent("Hi again").createdAt(Instant.parse("2026-12-26T16:00:00Z")).build();
        when(chatMessageRepository.findLatestMessagesByRoomIds(any())).thenReturn(List.of(newerDoc));

        List<ChatRoomDto> reopenedRes = service.listRoomDtos(haiId, FolderStatus.INBOX);
        assertThat(reopenedRes).extracting(ChatRoomDto::id).containsExactly(pinnedOldId, clearedId, directId);
        assertThat(reopenedRes.get(1).lastMessagePreview()).isEqualTo("Hi again");
    }

    @Test
    void clearRoomForUser_setsClearedAndHiddenAndClearsPin() {
        RoomMemberEntity m = member(directId, haiId, MemberRole.MEMBER);
        m.setPinnedAt(Instant.parse("2026-12-26T08:00:00Z"));
        when(roomMemberRepository.findByRoomIdAndUserId(directId, haiId)).thenReturn(Optional.of(m));
        when(roomMemberRepository.save(any(RoomMemberEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        service.clearRoomForUser(directId, haiId);
        assertThat(m.getClearedAt()).isNotNull();
        assertThat(m.getHiddenAt()).isNotNull();
        assertThat(m.getPinnedAt()).isNull();
        verify(roomMemberRepository).save(m);
    }

    @Test
    void getMessageDownloadLink_checksRoomMatchAndReturnsSignedDownloadLink() {
        UserEntity hai = user(haiId, "hai", "Phạm Đình Hải");
        ChatMessageDocument doc = ChatMessageDocument.builder()
                .id("msg-dl-1")
                .roomId(groupId.toString())
                .senderId(tamId.toString())
                .messageType(MessageType.IMAGE)
                .moderationStatus(ModerationStatus.SAFE)
                .build();

        when(roomMemberRepository.findByRoomIdAndUserId(groupId, haiId))
                .thenReturn(Optional.of(member(groupId, haiId, MemberRole.OWNER)));
        when(roomMemberRepository.findByRoomIdAndUserId(directId, haiId))
                .thenReturn(Optional.of(member(directId, haiId, MemberRole.MEMBER)));
        when(chatMessageRepository.findById("msg-dl-1")).thenReturn(Optional.of(doc));
        when(userRepository.findById(haiId)).thenReturn(Optional.of(hai));
        var expected = new com.aegischat.sync.MediaAccessFilterService.DownloadLink(
                "http://localhost:19000/raw-media/msg-dl-1.jpg?response-content-disposition=attachment",
                "msg-dl-1.jpg"
        );
        when(mediaAccessFilterService.presignDownloadUrl(doc, hai)).thenReturn(Optional.of(expected));

        assertThat(service.getMessageDownloadLink(groupId, "msg-dl-1", haiId)).isEqualTo(expected);

        assertThatThrownBy(() -> service.getMessageDownloadLink(directId, "msg-dl-1", haiId))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getStatus())
                .isEqualTo(HttpStatus.NOT_FOUND);

        when(mediaAccessFilterService.presignDownloadUrl(doc, hai)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.getMessageDownloadLink(groupId, "msg-dl-1", haiId))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getStatus())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    private static RoomMemberEntity member(UUID roomId, UUID userId, MemberRole role) {
        return RoomMemberEntity.builder()
                .roomId(roomId)
                .userId(userId)
                .memberRole(role)
                .joinedAt(Instant.now())
                .build();
    }

    private static UserEntity user(UUID id, String username, String displayName) {
        return UserEntity.builder()
                .id(id)
                .username(username)
                .displayName(displayName)
                .isActive(true)
                .build();
    }
}
