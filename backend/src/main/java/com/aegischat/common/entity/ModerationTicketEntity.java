package com.aegischat.common.entity;

import com.aegischat.common.enums.TicketStatus;
import com.aegischat.common.enums.TicketType;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Thực thể phiếu kiểm duyệt / khiếu nại ({@code moderation_tickets}) trên hàng chờ Admin.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Entity
@Table(name = "moderation_tickets")
public class ModerationTicketEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "mongo_message_id", nullable = false, length = 64)
    private String mongoMessageId;

    @Column(name = "room_id", nullable = false)
    private UUID roomId;

    @Column(name = "sender_id", nullable = false)
    private UUID senderId;

    @Column(name = "reporter_id")
    private UUID reporterId;

    @Enumerated(EnumType.STRING)
    @Column(name = "ticket_type", nullable = false, length = 32)
    private TicketType ticketType;

    @Column(name = "media_type", nullable = false, length = 16)
    private String mediaType;

    @Column(name = "ai_original_label", nullable = false, length = 40)
    private String aiOriginalLabel;

    @Column(name = "human_verified_label", length = 40)
    private String humanVerifiedLabel;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private TicketStatus status = TicketStatus.PENDING;

    @Column(name = "claimed_by")
    private UUID claimedBy;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Column(name = "moderator_note", columnDefinition = "text")
    private String moderatorNote;

    @Builder.Default
    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "resolved_at")
    private Instant resolvedAt;
}
