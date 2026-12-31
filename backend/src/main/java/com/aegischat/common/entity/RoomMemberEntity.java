package com.aegischat.common.entity;

import com.aegischat.common.enums.FolderStatus;
import com.aegischat.common.enums.MemberRole;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Thực thể thành viên phòng chat và trạng thái thư mục cá nhân ({@code room_members}).
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Entity
@Table(name = "room_members")
public class RoomMemberEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "room_id", nullable = false)
    private UUID roomId;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "member_role", nullable = false, length = 16)
    private MemberRole memberRole = MemberRole.MEMBER;

    @Column(length = 60)
    private String nickname;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "folder_status", nullable = false, length = 20)
    private FolderStatus folderStatus = FolderStatus.INBOX;

    @Builder.Default
    @Column(name = "is_muted", nullable = false)
    private boolean isMuted = false;

    @Builder.Default
    @Column(name = "marked_unread", nullable = false)
    private boolean markedUnread = false;

    @Column(name = "last_delivered_at")
    private Instant lastDeliveredAt;

    @Column(name = "last_read_at")
    private Instant lastReadAt;

    @Column(name = "pinned_at")
    private Instant pinnedAt;

    @Column(name = "cleared_at")
    private Instant clearedAt;

    @Column(name = "hidden_at")
    private Instant hiddenAt;

    @Builder.Default
    @Column(name = "joined_at", nullable = false)
    private Instant joinedAt = Instant.now();
}
