package com.aegischat.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.aegischat.common.dto.AuthDtos.UserSearchItemDto;
import com.aegischat.common.entity.FriendshipEntity;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.FriendshipStatus;
import com.aegischat.common.enums.Role;
import com.aegischat.common.mapper.UserMapper;
import com.aegischat.friend.FriendshipRepository;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;

class UserSearchServiceTest {

    private UserRepository userRepository;
    private FriendshipRepository friendshipRepository;
    private UserSearchService service;

    private final UUID haiId = UUID.fromString("11111111-1111-4111-8111-000000000003");
    private final UUID tamId = UUID.fromString("11111111-1111-4111-8111-000000000004");
    private final UUID namId = UUID.fromString("11111111-1111-4111-8111-000000000005");
    private final UUID kidId = UUID.fromString("11111111-1111-4111-8111-000000000006");
    private final UUID linhId = UUID.fromString("11111111-1111-4111-8111-000000000007");
    private final UUID blockedId = UUID.fromString("11111111-1111-4111-8111-000000000008");
    private final UUID adminId = UUID.fromString("11111111-1111-4111-8111-000000000002");
    private final UUID superAdminId = UUID.fromString("11111111-1111-4111-8111-000000000001");

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        friendshipRepository = mock(FriendshipRepository.class);
        UserMapper mapper = Mappers.getMapper(UserMapper.class);
        service = new UserSearchService(userRepository, friendshipRepository, mapper);

        when(userRepository.findByIsActiveTrue()).thenReturn(List.of(
                user(superAdminId, "superadmin", "Quản trị Hệ thống", Role.SUPER_ADMIN, AccountType.ADULT),
                user(adminId, "admin", "Kiểm duyệt viên AI", Role.ADMIN, AccountType.ADULT),
                user(haiId, "hai", "Phạm Đình Hải", Role.USER, AccountType.ADULT),
                user(tamId, "tam", "Nguyễn Hoài Tâm", Role.USER, AccountType.ADULT),
                user(namId, "nam", "Đặng Hoàng Nam", Role.USER, AccountType.ADULT),
                user(kidId, "kid_demo", "Gia Bảo", Role.USER, AccountType.MINOR),
                user(linhId, "linh_ngo", "Ngô Khánh Linh", Role.USER, AccountType.ADULT),
                user(blockedId, "spam_demo", "Trần Minh Khôi", Role.USER, AccountType.ADULT)
        ));

        when(friendshipRepository.findAllForUserWithStatus(haiId, FriendshipStatus.ACCEPTED)).thenReturn(List.of(
                friendship(haiId, tamId, FriendshipStatus.ACCEPTED),
                friendship(haiId, namId, FriendshipStatus.ACCEPTED),
                friendship(haiId, kidId, FriendshipStatus.ACCEPTED)
        ));
        when(friendshipRepository.findAllForUserWithStatus(haiId, FriendshipStatus.BLOCKED)).thenReturn(List.of(
                friendship(haiId, blockedId, FriendshipStatus.BLOCKED)
        ));
    }

    @Test
    void search_stripsLeadingAtSymbol() {
        List<UserSearchItemDto> res = service.searchUsers(haiId, "@kid_demo");
        assertThat(res).extracting(UserSearchItemDto::username).containsExactly("kid_demo");
    }

    @Test
    void search_matchesVietnameseDisplayNameWithAndWithoutDiacritics() {
        assertThat(service.searchUsers(haiId, "gia bao"))
                .extracting(UserSearchItemDto::username).containsExactly("kid_demo");
        assertThat(service.searchUsers(haiId, "Gia Bảo"))
                .extracting(UserSearchItemDto::username).containsExactly("kid_demo");
    }

    @Test
    void search_matchesMultiTokenWithoutDiacriticsIncludingDStroke() {
        assertThat(service.searchUsers(haiId, "dang nam"))
                .extracting(UserSearchItemDto::username).containsExactly("nam");
    }

    @Test
    void search_keepsAdminsVisibleExcludesSelfAndBlockedAndRanksFriendsFirst() {
        List<UserSearchItemDto> all = service.searchUsers(haiId, "");
        assertThat(all).extracting(UserSearchItemDto::username)
                .doesNotContain("hai", "spam_demo")
                .contains("admin", "superadmin", "linh_ngo");
        assertThat(all.subList(0, 3)).extracting(UserSearchItemDto::username)
                .containsExactlyInAnyOrder("tam", "nam", "kid_demo");

        List<UserSearchItemDto> admins = service.searchUsers(haiId, "admin");
        assertThat(admins).extracting(UserSearchItemDto::username)
                .containsExactly("admin", "superadmin");
    }

    private static UserEntity user(UUID id, String username, String displayName, Role role, AccountType type) {
        return UserEntity.builder()
                .id(id)
                .username(username)
                .displayName(displayName)
                .role(role)
                .accountType(type)
                .allowStrangerMessages(true)
                .isActive(true)
                .build();
    }

    private static FriendshipEntity friendship(UUID a, UUID b, FriendshipStatus status) {
        return FriendshipEntity.builder()
                .requesterId(a)
                .addresseeId(b)
                .status(status)
                .build();
    }
}
