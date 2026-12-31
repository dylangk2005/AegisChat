package com.aegischat.common.dto;

import com.aegischat.common.enums.FolderStatus;
import com.aegischat.common.enums.FriendshipStatus;
import com.aegischat.common.enums.MemberRole;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.ModerationStatus;
import com.aegischat.common.enums.RoomType;
import com.aegischat.common.enums.TrustLogStatus;
import com.aegischat.common.enums.TrustReasonType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Bộ DTO phòng chat, thành viên, kết bạn và lịch sử điểm uy tín trả ra client.
 */
public final class RoomDtos {

    private RoomDtos() {}

    public record GroupMemberAvatarDto(
            UUID userId,
            String displayName,
            String avatarObjectKey
    ) {}

    public record ChatRoomDto(
            UUID id,
            String name,
            RoomType roomType,
            String avatarObjectKey,
            String themeColor,
            UUID createdBy,
            Instant createdAt,
            UUID peerUserId,
            String lastMessagePreview,
            Instant lastMessageAt,
            UUID lastMessageSenderId,
            String lastMessageSenderName,
            MessageType lastMessageType,
            ModerationStatus lastMessageStatus,
            Instant peerMaxDeliveredAt,
            Instant peerMaxReadAt,
            boolean isMuted,
            Instant pinnedAt,
            int unreadCount,
            boolean markedUnread,
            int memberCount,
            List<GroupMemberAvatarDto> memberPreviews
    ) {}

    public record RoomMemberDto(
            UUID id,
            UUID roomId,
            UUID userId,
            MemberRole memberRole,
            String nickname,
            FolderStatus folderStatus,
            boolean isMuted,
            Instant joinedAt,
            Instant pinnedAt,
            boolean markedUnread
    ) {}

    public record RoomMemberProfileDto(
            UUID userId,
            String username,
            String displayName,
            String nickname,
            String avatarObjectKey,
            MemberRole memberRole,
            Instant joinedAt,
            Instant lastDeliveredAt,
            Instant lastReadAt
    ) {}

    public record FriendshipDto(
            UUID id,
            UUID requesterId,
            UUID addresseeId,
            FriendshipStatus status,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record TrustScoreLogDto(
            UUID id,
            UUID userId,
            UUID roomId,
            String mongoMessageId,
            TrustReasonType reasonType,
            String predictedLabel,
            int deltaScore,
            int scoreAfter,
            TrustLogStatus logStatus,
            Instant createdAt
    ) {}
}
