package com.aegischat.media.image;

import com.aegischat.admin.AiGlobalConfigRepository;
import com.aegischat.admin.ModelVersionRepository;
import com.aegischat.auth.UserRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.dto.ModerationJobDto;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.ModerationStatus;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.config.RabbitMqConfig;
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.RoomService;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import java.io.ByteArrayInputStream;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.ObjectMapper;

/**
 * Điều phối upload ảnh chat và đẩy job kiểm duyệt AI bất đồng bộ (F07, zone Tâm).
 *
 * <p>Luồng chính: Check thành viên & TrustScore -> Validate MIME/10MB -> Tính SHA-256 & lưu MinIO
 * -> Ghi MongoDB PENDING -> Bắn STOMP skeleton (nếu trust >= 50) -> RabbitMQ {@code mod.image}.
 */
@Service
public class ImageModerationService {

    private static final long MAX_IMAGE_BYTES = 10L * 1024 * 1024;
    private static final Set<String> ALLOWED_MIME = Set.of("image/jpeg", "image/png", "image/webp");

    private final RoomService roomService;
    private final UserRepository userRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final ModelVersionRepository modelVersionRepository;
    private final AiGlobalConfigRepository aiGlobalConfigRepository;
    private final MinioClient minioClient;
    private final RabbitTemplate rabbitTemplate;
    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectMapper objectMapper;
    private final String rawBucket;

    public ImageModerationService(
            RoomService roomService,
            UserRepository userRepository,
            ChatMessageRepository chatMessageRepository,
            ModelVersionRepository modelVersionRepository,
            AiGlobalConfigRepository aiGlobalConfigRepository,
            MinioClient minioClient,
            RabbitTemplate rabbitTemplate,
            SimpMessagingTemplate messagingTemplate,
            ObjectMapper objectMapper,
            @Value("${aegis.minio.bucket-raw-media:raw-media}") String rawBucket
    ) {
        this.roomService = roomService;
        this.userRepository = userRepository;
        this.chatMessageRepository = chatMessageRepository;
        this.modelVersionRepository = modelVersionRepository;
        this.aiGlobalConfigRepository = aiGlobalConfigRepository;
        this.minioClient = minioClient;
        this.rabbitTemplate = rabbitTemplate;
        this.messagingTemplate = messagingTemplate;
        this.objectMapper = objectMapper;
        this.rawBucket = rawBucket;
    }

    /**
     * Kiểm tra hợp lệ ảnh, lưu MinIO/MongoDB và đẩy job sang hàng đợi {@code moderation.image.queue}.
     *
     * @throws ApiException 403 nếu tài khoản bị hạn chế media ({@code trustScore < 20}); 400 nếu sai MIME hoặc > 10MB
     */
    public Map<String, Object> uploadImage(UUID senderId, UUID roomId, MultipartFile file) {
        // [Bước 1] [SECURITY] Xác minh thành viên phòng và quyền gửi media (trustScore >= 20)
        roomService.assertRoomMember(roomId, senderId);
        UserEntity sender = userRepository.findById(senderId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND, "Không tìm thấy người gửi."));

        if (sender.getTrustScore() < 20
                || (sender.getMediaRestrictedUntil() != null && sender.getMediaRestrictedUntil().isAfter(Instant.now()))) {
            throw new ApiException(ErrorCode.MEDIA_USER_RESTRICTED);
        }

        // [Bước 2] Kiểm tra định dạng JPEG/PNG/WEBP và kích thước <= 10MB
        if (file == null || file.isEmpty()) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Tệp ảnh đang trống.");
        }
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Ảnh không được vượt quá 10 MB.");
        }
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_MIME.contains(contentType.toLowerCase())) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Chỉ hỗ trợ ảnh định dạng JPEG, PNG hoặc WebP.");
        }

        // [Bước 3] Đọc byte gốc và tính SHA-256 (ai-service dùng để cache ảnh sạch, tránh hash va chạm)
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (Exception ex) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Không thể đọc dữ liệu tệp ảnh.");
        }
        String sha256 = sha256Hex(bytes);

        String ext = switch (contentType.toLowerCase()) {
            case "image/png" -> "png";
            case "image/webp" -> "webp";
            default -> "jpg";
        };
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        String msgId = UUID.randomUUID().toString();
        String objectKey = String.format("%d/%02d/%02d/%s.%s", today.getYear(), today.getMonthValue(), today.getDayOfMonth(), msgId, ext);
        String fullObjectKey = rawBucket + "/" + objectKey;

        try {
            minioClient.putObject(
                    PutObjectArgs.builder()
                            .bucket(rawBucket)
                            .object(objectKey)
                            .stream(new ByteArrayInputStream(bytes), bytes.length, -1)
                            .contentType(contentType)
                            .build()
            );
        } catch (Exception ex) {
            throw new ApiException(ErrorCode.EXT_STORAGE_UNAVAILABLE, "Không thể lưu ảnh lên kho lưu trữ.");
        }

        ChatMessageDocument doc = new ChatMessageDocument();
        doc.setId(msgId);
        doc.setRoomId(roomId.toString());
        doc.setSenderId(senderId.toString());
        doc.setMessageType(MessageType.IMAGE);
        doc.setModerationStatus(ModerationStatus.PENDING);
        doc.setMediaPayload(Map.of(
                "raw_object_key", fullObjectKey,
                "mime_type", contentType,
                "file_size_bytes", bytes.length,
                "sha256_hash", sha256
        ));
        doc.setCreatedAt(Instant.now());
        doc.setUpdatedAt(Instant.now());
        chatMessageRepository.save(doc);

        // Pre-moderation suppression: only broadcast skeleton when sender trust_score >= 50.
        if (sender.getTrustScore() >= 50) {
            messagingTemplate.convertAndSend(
                    "/topic/room." + roomId,
                    (Object) Map.of("eventType", "NEW_MESSAGE_PENDING", "messageId", msgId, "senderId", senderId.toString(), "mediaType", "IMAGE")
            );
        }

        String activeVersion = modelVersionRepository.findByIsActiveTrue()
                .map(mv -> mv.getVersionTag())
                .orElse("v1.0.0");

        ModerationJobDto job = new ModerationJobDto(
                msgId,
                roomId.toString(),
                senderId.toString(),
                "IMAGE",
                fullObjectKey,
                sender.getTrustScore(),
                activeVersion,
                loadGlobalConfigDto()
        );
        byte[] payload = objectMapper.writeValueAsBytes(job);
        rabbitTemplate.send(
                RabbitMqConfig.MOD_EXCHANGE,
                RabbitMqConfig.RK_IMAGE,
                MessageBuilder.withBody(payload).setContentType(MessageProperties.CONTENT_TYPE_JSON).build()
        );

        return Map.of("messageId", msgId, "moderationStatus", ModerationStatus.PENDING.name());
    }

    private ModerationJobDto.GlobalConfigDto loadGlobalConfigDto() {
        var cfgOpt = aiGlobalConfigRepository.findAll().stream().findFirst();
        if (cfgOpt.isEmpty()) {
            return new ModerationJobDto.GlobalConfigDto(
                    0.45, 0.80, 0.75, 0.15,
                    Map.of("Blood_Gore", 1.15, "Weapon_Threat", 1.10, "Fighting_Assault", 1.00)
            );
        }
        var c = cfgOpt.get();
        Map<String, Double> weights = new HashMap<>();
        c.getClassSeverityWeights().forEach((k, v) -> weights.put(k, ((Number) v).doubleValue()));
        return new ModerationJobDto.GlobalConfigDto(
                c.getBaseThetaBlur().doubleValue(),
                c.getBaseThetaBlock().doubleValue(),
                c.getUncertaintyEntropyTau().doubleValue(),
                c.getUncertaintyMarginTau().doubleValue(),
                weights
        );
    }

    private static String sha256Hex(byte[] bytes) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(bytes);
            StringBuilder sb = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
