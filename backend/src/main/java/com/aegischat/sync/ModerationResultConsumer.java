package com.aegischat.sync;

import com.aegischat.admin.ModerationTicketRepository;
import com.aegischat.auth.UserRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.dto.ChatMessageViewDto;
import com.aegischat.common.dto.ModerationResultDto;
import com.aegischat.common.entity.ModerationTicketEntity;
import com.aegischat.common.entity.RoomMemberEntity;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.ModerationStatus;
import com.aegischat.common.enums.TicketStatus;
import com.aegischat.common.enums.TicketType;
import com.aegischat.config.RabbitMqConfig;
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.RoomMemberRepository;
import com.aegischat.trust.TrustScoreService;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * Consumer nhận kết quả chấm điểm từ {@code ai-service} qua {@code moderation.result.queue}.
 *
 * <p>Luồng xử lý:
 * MongoDB ({@code chat_messages}) -> trừ điểm TrustScore nếu BLOCKED -> tạo {@code moderation_tickets}
 * (khi PREMOD_HOLD / bất định / MINOR_BLURRED) -> phát STOMP đã lọc quyền cho từng thành viên.
 */
@Slf4j
@RequiredArgsConstructor
@Service
public class ModerationResultConsumer {

    private final ChatMessageRepository chatMessageRepository;
    private final UserRepository userRepository;
    private final RoomMemberRepository roomMemberRepository;
    private final ModerationTicketRepository ticketRepository;
    private final TrustScoreService trustScoreService;
    private final MediaAccessFilterService mediaAccessFilterService;
    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectMapper objectMapper;

    /** Lắng nghe queue kết quả AI và điều phối xử lý giao dịch. */
    @RabbitListener(queues = RabbitMqConfig.RESULT_QUEUE)
    public void onResult(Message message) {
        ModerationResultDto result = objectMapper.readValue(message.getBody(), ModerationResultDto.class);
        handleModerationResult(result);
    }

    /**
     * Cập nhật kết quả AI vào MongoDB, kích hoạt phạt/tạo phiếu kiểm duyệt và đẩy sự kiện real-time cho từng viewer.
     */
    @Transactional
    public void handleModerationResult(ModerationResultDto result) {
        // [Bước 1] Tra cứu message PENDING tương ứng trong MongoDB
        ChatMessageDocument doc = chatMessageRepository.findById(result.messageId()).orElse(null);
        if (doc == null) {
            return;
        }

        ModerationStatus newStatus = ModerationStatus.valueOf(result.action());
        UUID roomId = UUID.fromString(doc.getRoomId());
        UUID senderId = UUID.fromString(doc.getSenderId());

        Map<String, Object> aiMeta = new HashMap<>();
        aiMeta.put("model_version", result.modelVersion());
        aiMeta.put("cache_hit", result.cacheHit());
        aiMeta.put("inference_latency_ms", result.latencyMs());
        aiMeta.put("predicted_class", result.predictedClass());
        aiMeta.put("dominant_violation_class", result.dominantViolationClass());
        aiMeta.put("probabilities", result.probs());
        aiMeta.put("violation_score", result.violationScore());
        aiMeta.put("entropy_uncertainty", result.entropy());
        aiMeta.put("margin_confidence", result.margin());
        aiMeta.put("is_uncertain_flagged", result.isUncertain());
        aiMeta.put("applied_context", Map.of(
                "dynamic_theta_blur", result.dynamicThetaBlur(),
                "dynamic_theta_block", result.dynamicThetaBlock()
        ));
        if (result.gradcamKey() != null) {
            aiMeta.put("explainability", Map.of(
                    "gradcam_object_key", result.gradcamKey(),
                    "target_layer", result.targetLayer(),
                    "activation_bbox", result.bbox() != null ? result.bbox() : List.of()
            ));
        }
        if (result.videoAnalysis() != null) {
            aiMeta.put("video_analysis", result.videoAnalysis());
        }

        // [Bước 2] Lưu metadata XAI (Grad-CAM, entropy, margin, timeline video) và trạng thái mới vào MongoDB
        doc.setModerationStatus(newStatus);
        doc.setAiMetadata(aiMeta);
        doc.setUpdatedAt(Instant.now());
        chatMessageRepository.save(doc);

        // [Bước 3] Nếu bị AI chặn tự động -> trừ điểm TrustScore lũy tiến 24h và báo riêng cho người gửi
        if (newStatus == ModerationStatus.BLOCKED) {
            var scoreLog = trustScoreService.applyAutoBlockedPenalty(senderId, roomId, doc.getId(), result.predictedClass());
            messagingTemplate.convertAndSendToUser(
                    senderId.toString(),
                    "/queue/moderation-alerts",
                    Map.of("eventType", "TRUST_SCORE_UPDATED", "trustScore", scoreLog.getScoreAfter(), "delta", scoreLog.getDeltaScore(), "messageId", doc.getId())
            );
        }

        // [Bước 4] Sinh ticket kiểm duyệt tự động khi PREMOD_HOLD, AI bất định, hoặc BLURRED trong phòng có MINOR
        if (newStatus == ModerationStatus.PREMOD_HOLD) {
            createTicketIfAbsent(doc, roomId, senderId, TicketType.PREMOD_HOLD, result);
        } else if (result.isUncertain()) {
            createTicketIfAbsent(doc, roomId, senderId, TicketType.UNCERTAIN_AUTO_FLAG, result);
        }

        List<RoomMemberEntity> members = roomMemberRepository.findByRoomId(roomId);
        List<UUID> memberIds = members.stream().map(RoomMemberEntity::getUserId).toList();
        Map<UUID, UserEntity> usersById = new HashMap<>();
        userRepository.findAllById(memberIds).forEach(u -> usersById.put(u.getId(), u));

        if (newStatus == ModerationStatus.BLURRED) {
            boolean hasMinor = usersById.values().stream().anyMatch(u -> u.getAccountType() == AccountType.MINOR);
            if (hasMinor) {
                createTicketIfAbsent(doc, roomId, senderId, TicketType.MINOR_BLURRED, result);
            }
        }

        // [Bước 5] [SECURITY] Lọc quyền truy cập riêng cho từng thành viên trước khi đẩy STOMP
        for (RoomMemberEntity member : members) {
            UserEntity viewer = usersById.get(member.getUserId());
            if (viewer == null) continue;
            ChatMessageViewDto redacted = mediaAccessFilterService.toClientView(doc, viewer);
            messagingTemplate.convertAndSendToUser(
                    viewer.getId().toString(),
                    "/queue/room-events",
                    Map.of("eventType", "MODERATION_UPDATED", "roomId", doc.getRoomId(), "message", redacted)
            );
        }
    }

    private void createTicketIfAbsent(
            ChatMessageDocument doc,
            UUID roomId,
            UUID senderId,
            TicketType ticketType,
            ModerationResultDto result
    ) {
        if (ticketRepository.findByMongoMessageIdAndTicketType(doc.getId(), ticketType).isPresent()) {
            return;
        }
        ModerationTicketEntity ticket = new ModerationTicketEntity();
        ticket.setMongoMessageId(doc.getId());
        ticket.setRoomId(roomId);
        ticket.setSenderId(senderId);
        ticket.setTicketType(ticketType);
        ticket.setMediaType(result.mediaType());
        ticket.setAiOriginalLabel(result.predictedClass());
        ticket.setStatus(TicketStatus.PENDING);
        ModerationTicketEntity saved = ticketRepository.save(ticket);

        messagingTemplate.convertAndSend(
                "/topic/admin.tickets",
                (Object) Map.of("eventType", "NEW_HIGH_PRIORITY_TICKET", "ticketId", saved.getId(), "ticketType", ticketType.name())
        );
    }
}
