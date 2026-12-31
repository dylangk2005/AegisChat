package com.aegischat.auth;

import com.aegischat.common.dto.AuthDtos.UserSearchItemDto;
import com.aegischat.common.entity.FriendshipEntity;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.FriendshipStatus;
import com.aegischat.common.mapper.UserMapper;
import com.aegischat.friend.FriendshipRepository;
import java.text.Normalizer;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Tìm kiếm người dùng thông minh:
 * <ul>
 *   <li>Tự bỏ ký tự {@code @} ở đầu từ khóa.</li>
 *   <li>Khớp theo cả {@code username} và {@code displayName} không phân biệt hoa/thường và dấu tiếng Việt (hỗ trợ đa từ).</li>
 *   <li>Ưu tiên bạn bè {@code ACCEPTED} lên đầu, loại trừ chính mình và tài khoản {@code BLOCKED}.</li>
 *   <li>Giữ nguyên tài khoản {@code ADMIN}/{@code SUPER_ADMIN} trong kết quả để tiện demo &amp; hỗ trợ.</li>
 * </ul>
 */
@RequiredArgsConstructor
@Service
public class UserSearchService {

    private static final int MAX_RESULTS = 50;
    private static final Pattern COMBINING_MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern WHITESPACE = Pattern.compile("\\s+");

    private final UserRepository userRepository;
    private final FriendshipRepository friendshipRepository;
    private final UserMapper userMapper;

    @Transactional(readOnly = true)
    public List<UserSearchItemDto> searchUsers(UUID viewerId, String rawKeyword) {
        String trimmed = rawKeyword == null ? "" : rawKeyword.trim();
        String clean = trimmed.replaceFirst("^@+", "").trim();
        String kwNorm = normalize(clean);
        String[] tokens = kwNorm.isEmpty() ? new String[0] : kwNorm.split(" ");

        Set<UUID> friendIds = collectPeerIds(viewerId, FriendshipStatus.ACCEPTED);
        Set<UUID> blockedIds = collectPeerIds(viewerId, FriendshipStatus.BLOCKED);

        return userRepository.findByIsActiveTrue().stream()
                .filter(u -> !u.getId().equals(viewerId))
                .filter(u -> !blockedIds.contains(u.getId()))
                .map(u -> new Candidate(u, normalize(u.getUsername()), normalize(u.getDisplayName()),
                        friendIds.contains(u.getId())))
                .filter(c -> matches(c, kwNorm, tokens))
                .sorted(Comparator
                        .comparingInt((Candidate c) -> c.isFriend ? 0 : 1)
                        .thenComparingInt(c -> matchRank(c, kwNorm))
                        .thenComparing(c -> c.normDisplayName)
                        .thenComparing(c -> c.normUsername))
                .limit(MAX_RESULTS)
                .map(c -> userMapper.toSearchItemDto(c.user))
                .toList();
    }

    private Set<UUID> collectPeerIds(UUID viewerId, FriendshipStatus status) {
        Set<UUID> ids = new HashSet<>();
        for (FriendshipEntity f : friendshipRepository.findAllForUserWithStatus(viewerId, status)) {
            ids.add(f.getRequesterId().equals(viewerId) ? f.getAddresseeId() : f.getRequesterId());
        }
        return ids;
    }

    private static boolean matches(Candidate c, String kwNorm, String[] tokens) {
        if (kwNorm.isEmpty()) {
            return true;
        }
        if (c.normUsername.contains(kwNorm) || c.normDisplayName.contains(kwNorm)) {
            return true;
        }
        for (String tok : tokens) {
            if (!c.normDisplayName.contains(tok) && !c.normUsername.contains(tok)) {
                return false;
            }
        }
        return true;
    }

    private static int matchRank(Candidate c, String kwNorm) {
        if (kwNorm.isEmpty()) {
            return 0;
        }
        if (c.normUsername.equals(kwNorm) || c.normDisplayName.equals(kwNorm)) {
            return 0;
        }
        if (c.normUsername.startsWith(kwNorm) || c.normDisplayName.startsWith(kwNorm)) {
            return 1;
        }
        for (String word : c.normDisplayName.split(" ")) {
            if (word.startsWith(kwNorm)) {
                return 1;
            }
        }
        return 2;
    }

    static String normalize(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        String nfd = Normalizer.normalize(value, Normalizer.Form.NFD);
        String stripped = COMBINING_MARKS.matcher(nfd).replaceAll("")
                .replace('đ', 'd')
                .replace('Đ', 'd')
                .toLowerCase(Locale.ROOT)
                .trim();
        return WHITESPACE.matcher(stripped).replaceAll(" ");
    }

    private record Candidate(UserEntity user, String normUsername, String normDisplayName, boolean isFriend) {}
}
