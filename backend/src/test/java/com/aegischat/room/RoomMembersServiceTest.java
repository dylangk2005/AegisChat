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
import com.aegischat.common.dto.RoomDtos.RoomMemberProfileDto;
import com.aegischat.common.entity.ChatRoomEntity;
import com.aegischat.common.entity.FriendshipEntity;
import com.aegischat.common.entity.RoomMemberEntity;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.FriendshipStatus;
import com.aegischat.common.enums.MemberRole;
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
    private FriendshipRepository friendshipRepository;
    private UserRepository userRepository;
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
        ChatMessageRepository chatMessageRepository = mock(ChatMessageRepository.class);
        MediaAccessFilterService mediaAccessFilterService = mock(MediaAccessFilterService.class);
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
