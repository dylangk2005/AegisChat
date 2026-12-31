package com.aegischat.admin;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.dto.AdminDtos.ModerationTicketDto;
import com.aegischat.common.dto.ChatMessageViewDto;
import com.aegischat.common.dto.PolyglotSyncEventDto;
import com.aegischat.common.entity.ChatRoomEntity;
import com.aegischat.common.entity.ModerationTicketEntity;
import com.aegischat.common.entity.TrainingSampleEntity;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.Role;
import com.aegischat.common.enums.RoomType;
import com.aegischat.common.enums.TicketStatus;
import com.aegischat.common.enums.TicketType;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.common.mapper.AdminMapper;
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.ChatRoomRepository;
import com.aegischat.sync.MediaAccessFilterService;
import com.aegischat.sync.PolyglotSyncPublisher;
import com.aegischat.trust.TrustScoreService;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nghiệp vụ tiếp nhận (claim) và phân xử phiếu kiểm duyệt Human-in-the-Loop cho Admin (F08/F11).
 *
 * <p>Luồng phân xử: PostgreSQL ({@code moderation_tickets}, {@code trust_score_logs}, {@code training_samples},
 * {@code audit_logs}) -> RabbitMQ ({@code db.sync.queue}) -> MongoDB ({@code chat_messages}) -> STOMP.
 */
@Slf4j
@RequiredArgsConstructor
@Service
public class AdminTicketService {

    private final ModerationTicketRepository ticketRepository;
    private final TrainingSampleRepository trainingSampleRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final ChatRoomRepository chatRoomRepository;
    private final UserRepository userRepository;
    private final MediaAccessFilterService mediaAccessFilterService;
    private final TrustScoreService trustScoreService;
    private final AuditLogService auditLogService;
    private final PolyglotSyncPublisher syncPublisher;
    private final AdminMapper adminMapper;

    /** Liệt kê phiếu kiểm duyệt trên hàng chờ Admin, có thể lọc theo {@code status}. */
    @Transactional(readOnly = true)
    public List<ModerationTicketDto> listTickets(TicketStatus status) {
        List<ModerationTicketEntity> entities = status != null
                ? ticketRepository.findByStatusOrderByCreatedAtDesc(status)
                : ticketRepository.findAllByOrderByCreatedAtDesc();
        return entities.stream().map(adminMapper::toTicketDto).toList();
    }

    /**
     * Lấy chi tiết phiếu kèm URL ảnh/video gốc và bản đồ nhiệt Grad-CAM++ đã ký ngắn hạn cho Admin.
     *
     * @throws ApiException 404 nếu phiếu hoặc tài khoản Admin không tồn tại
     */
    @Transactional(readOnly = true)
    public Map<String, Object> getTicketDetail(UUID ticketId, UUID adminId) {
        ModerationTicketEntity ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ApiException(ErrorCode.ADMIN_TICKET_NOT_FOUND));
        UserEntity adminViewer = userRepository.findById(adminId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND, "Không tìm thấy tài khoản kiểm duyệt viên."));
        ChatMessageDocument msg = chatMessageRepository.findById(ticket.getMongoMessageId()).orElse(null);
        ChatMessageViewDto msgView = msg != null ? mediaAccessFilterService.toClientView(msg, adminViewer) : null;
        ChatRoomEntity room = chatRoomRepository.findById(ticket.getRoomId()).orElse(null);
        String roomName;
        if (room != null && room.getName() != null && !room.getName().isBlank()) {
            roomName = room.getName();
        } else if (room != null && room.getRoomType() == RoomType.DIRECT) {
            roomName = "Trò chuyện 1-1";
        } else {
            roomName = "Cuộc trò chuyện";
        }

        Map<String, Object> result = new HashMap<>();
        result.put("ticket", adminMapper.toTicketDto(ticket));
        result.put("message", msgView);
        result.put("roomName", roomName);
        return result;
    }

    /**
     * Admin nhận khóa xử lý một phiếu để tránh hai người duyệt đè lên nhau.
     *
     * @throws ApiException 409 nếu phiếu đã có Admin khác nhận hoặc đã đóng
     */
    @Transactional
    public ModerationTicketDto claimTicket(UUID ticketId, UUID adminId) {
        ModerationTicketEntity ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ApiException(ErrorCode.ADMIN_TICKET_NOT_FOUND));
        if (ticket.getStatus() == TicketStatus.IN_REVIEW && ticket.getClaimedBy() != null && !ticket.getClaimedBy().equals(adminId)) {
            throw new ApiException(ErrorCode.ADMIN_TICKET_ALREADY_CLAIMED);
        }
        if (ticket.getStatus() == TicketStatus.APPROVED_SAFE || ticket.getStatus() == TicketStatus.CONFIRMED_VIOLATION) {
            throw new ApiException(ErrorCode.ADMIN_TICKET_ALREADY_RESOLVED);
        }
        ticket.setStatus(TicketStatus.IN_REVIEW);
        ticket.setClaimedBy(adminId);
        return adminMapper.toTicketDto(ticketRepository.save(ticket));
    }

    /**
     * Hủy nhận xử lý phiếu để đưa về hàng chờ {@code PENDING}.
     * Chỉ người đang giữ phiếu hoặc {@code SUPER_ADMIN} mới được phép thao tác.
     */
    @Transactional
    public ModerationTicketDto unclaimTicket(UUID ticketId, UUID adminId, Role adminRole) {
        ModerationTicketEntity ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ApiException(ErrorCode.ADMIN_TICKET_NOT_FOUND));
        if (ticket.getStatus() == TicketStatus.APPROVED_SAFE || ticket.getStatus() == TicketStatus.CONFIRMED_VIOLATION) {
            throw new ApiException(ErrorCode.ADMIN_TICKET_ALREADY_RESOLVED);
        }
        if (ticket.getStatus() == TicketStatus.IN_REVIEW
                && ticket.getClaimedBy() != null
                && !ticket.getClaimedBy().equals(adminId)
                && adminRole != Role.SUPER_ADMIN) {
            throw new ApiException(
                    ErrorCode.ADMIN_TICKET_ALREADY_CLAIMED,
                    "Chỉ kiểm duyệt viên đang giữ phiếu hoặc Quản trị cấp cao mới có thể hủy nhận phiếu."
            );
        }
        ticket.setStatus(TicketStatus.PENDING);
        ticket.setClaimedBy(null);
        return adminMapper.toTicketDto(ticketRepository.save(ticket));
    }

    /**
     * Chốt phán quyết cuối cùng của con người, cập nhật điểm uy tín, lưu mẫu Active Learning và phát event đồng bộ Polyglot.
     *
     * <p>Tác động phụ: ghi PostgreSQL + bắn sự kiện {@code PolyglotSyncEventDto} sang RabbitMQ.
     */
    @Transactional
    public ModerationTicketDto resolveTicket(
            UUID ticketId,
            UUID adminId,
            Role adminRole,
            String decision,
            String groundTruthLabel,
            String moderatorNote,
            boolean addToTraining
    ) {
        // [Bước 1] Cập nhật trạng thái phiếu và nhãn chuẩn do kiểm duyệt viên xác nhận
        ModerationTicketEntity ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new ApiException(ErrorCode.ADMIN_TICKET_NOT_FOUND));

        boolean approveSafe = "APPROVE_SAFE".equalsIgnoreCase(decision) || "SAFE".equalsIgnoreCase(decision);
        ticket.setStatus(approveSafe ? TicketStatus.APPROVED_SAFE : TicketStatus.CONFIRMED_VIOLATION);
        ticket.setHumanVerifiedLabel(groundTruthLabel);
        ticket.setReviewedBy(adminId);
        ticket.setModeratorNote(moderatorNote);
        ticket.setResolvedAt(Instant.now());
        ModerationTicketEntity saved = ticketRepository.save(ticket);

        // [Bước 2] Điều chỉnh TrustScore: duyệt an toàn hoàn 100% điểm; bác khiếu nại -10; xác nhận vi phạm -25
        if (approveSafe) {
            trustScoreService.refundPenaltyForMessage(ticket.getSenderId(), ticket.getRoomId(), ticket.getMongoMessageId());
        } else if (ticket.getTicketType() == TicketType.FALSE_POSITIVE_APPEAL) {
            trustScoreService.applyAppealRejected(ticket.getSenderId(), ticket.getRoomId(), ticket.getMongoMessageId(), groundTruthLabel);
        } else {
            trustScoreService.applyAdminConfirmedViolation(ticket.getSenderId(), ticket.getRoomId(), ticket.getMongoMessageId(), groundTruthLabel);
        }

        // [Bước 3] Nếu tick Active Learning -> đẩy mẫu vào training_samples (nhân trọng số 2.0 khi AI đoán sai)
        // [FIX] Với VIDEO, ưu tiên lấy evidence_frame_key (.webp khung vi phạm đỉnh điểm) thay vì raw .mp4
        ChatMessageDocument doc = chatMessageRepository.findById(ticket.getMongoMessageId()).orElse(null);
        String trainingMediaKey = resolveTrainingMediaKey(doc, ticket.getMediaType());
        if (addToTraining && trainingMediaKey != null) {
            TrainingSampleEntity sample = TrainingSampleEntity.builder()
                    .ticketId(saved.getId())
                    .mongoMessageId(ticket.getMongoMessageId())
                    .mediaObjectKey(trainingMediaKey)
                    .groundTruthLabel(groundTruthLabel)
                    .sampleSource("VIDEO".equalsIgnoreCase(ticket.getMediaType()) ? "VIDEO_FRAME" : "APPEAL")
                    .sampleWeight(!groundTruthLabel.equalsIgnoreCase(ticket.getAiOriginalLabel())
                            ? new BigDecimal("2.00")
                            : new BigDecimal("1.00"))
                    .status("READY_FOR_TRAIN")
                    .build();
            trainingSampleRepository.save(sample);
        }

        // [Bước 4] Ghi audit log hành động của Admin
        auditLogService.record(
                adminId,
                adminRole,
                "RESOLVE_TICKET",
                saved.getId().toString(),
                Map.of("decision", decision, "groundTruthLabel", groundTruthLabel)
        );

        // [Bước 5] [IDEMPOTENT] Tăng syncVersion và phát sự kiện đồng bộ sang MongoDB qua RabbitMQ
        int nextVersion = (doc != null ? doc.getSyncVersion() : 1) + 1;
        syncPublisher.publish(new PolyglotSyncEventDto(
                UUID.randomUUID().toString(),
                ticket.getMongoMessageId(),
                ticket.getRoomId().toString(),
                approveSafe ? "OVERRIDDEN_SAFE" : "OVERRIDDEN_BLOCKED",
                Map.of(
                        "ticketId", saved.getId().toString(),
                        "verifiedLabel", groundTruthLabel,
                        "reviewedBy", adminId.toString(),
                        "reviewedAt", Instant.now().toString()
                ),
                nextVersion
        ));

        log.info("Resolved ticketId={} status={} groundTruth={}", saved.getId(), saved.getStatus(), groundTruthLabel);
        return adminMapper.toTicketDto(saved);
    }

    /**
     * Chọn đúng key ảnh để đưa vào {@code training_samples}:
     * với VIDEO, ưu tiên {@code evidence_frame_key} (.webp của giây vi phạm đỉnh điểm) thay vì file .mp4 gốc.
     */
    private String resolveTrainingMediaKey(ChatMessageDocument doc, String mediaType) {
        if (doc == null) {
            return null;
        }
        if ("VIDEO".equalsIgnoreCase(mediaType) && doc.getAiMetadata() != null) {
            Object vaObj = doc.getAiMetadata().get("video_analysis");
            if (vaObj instanceof Map<?, ?> vaMap) {
                Object segsObj = vaMap.get("violated_segments");
                if (segsObj instanceof List<?> segList) {
                    String bestKey = null;
                    double bestScore = -1.0;
                    for (Object item : segList) {
                        if (item instanceof Map<?, ?> segMap && segMap.get("evidence_frame_key") != null) {
                            String candidateKey = String.valueOf(segMap.get("evidence_frame_key")).trim();
                            if (candidateKey.isEmpty()) {
                                continue;
                            }
                            double score = segMap.get("max_score") instanceof Number n ? n.doubleValue() : 0.0;
                            if (bestKey == null || score > bestScore) {
                                bestKey = candidateKey;
                                bestScore = score;
                            }
                        }
                    }
                    if (bestKey != null) {
                        return bestKey;
                    }
                }
            }
        }
        if (doc.getMediaPayload() != null && doc.getMediaPayload().get("raw_object_key") != null) {
            return String.valueOf(doc.getMediaPayload().get("raw_object_key"));
        }
        return null;
    }
}
