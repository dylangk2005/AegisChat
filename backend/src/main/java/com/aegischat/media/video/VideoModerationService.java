package com.aegischat.media.video;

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
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.stream.DoubleStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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
 * Điều phối upload video chat (MP4/WEBM <= 50MB, thời lượng <= 60s qua {@code ffprobe}) và đẩy sang
 * hàng đợi {@code moderation.video.queue} tách riêng để không nghẽn luồng ảnh (F10, zone Nam).
 */
@Service
public class VideoModerationService {

    private static final Logger log = LoggerFactory.getLogger(VideoModerationService.class);
    private static final long MAX_VIDEO_BYTES = 50L * 1024 * 1024;
    private static final Set<String> ALLOWED_MIME = Set.of("video/mp4", "video/webm");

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
    private final int maxDurationSec;

    public VideoModerationService(
            RoomService roomService,
            UserRepository userRepository,
            ChatMessageRepository chatMessageRepository,
            ModelVersionRepository modelVersionRepository,
            AiGlobalConfigRepository aiGlobalConfigRepository,
            MinioClient minioClient,
            RabbitTemplate rabbitTemplate,
            SimpMessagingTemplate messagingTemplate,
            ObjectMapper objectMapper,
            @Value("${aegis.minio.bucket-raw-media:raw-media}") String rawBucket,
            @Value("${aegis.video.max-duration-sec:60}") int maxDurationSec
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
        this.maxDurationSec = maxDurationSec;
    }

    /**
     * Kiểm tra kích thước/định dạng/thời lượng <= 60s, lưu MinIO/MongoDB và đẩy job sang {@code mod.video}.
     *
     * @throws ApiException 403 nếu bị hạn chế media; 400 nếu > 50MB, sai MIME, tệp hỏng hoặc dài hơn 60 giây;
     *                      503 nếu máy chủ không chạy được ffprobe
     */
    public Map<String, Object> uploadVideo(UUID senderId, UUID roomId, MultipartFile file) {
        // [Bước 1] [SECURITY] Xác minh thành viên phòng và quyền gửi media (trustScore >= 20)
        roomService.assertRoomMember(roomId, senderId);
        UserEntity sender = userRepository.findById(senderId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND, "Không tìm thấy người gửi."));

        if (sender.getTrustScore() < 20
                || (sender.getMediaRestrictedUntil() != null && sender.getMediaRestrictedUntil().isAfter(Instant.now()))) {
            throw new ApiException(ErrorCode.MEDIA_USER_RESTRICTED);
        }

        // [Bước 2] Validate MIME MP4/WEBM và giới hạn dung lượng 50MB
        if (file == null || file.isEmpty()) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Tệp video đang trống.");
        }
        if (file.getSize() > MAX_VIDEO_BYTES) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Video không được vượt quá 50 MB.");
        }
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_MIME.contains(contentType.toLowerCase())) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Chỉ hỗ trợ video định dạng MP4 hoặc WebM.");
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (Exception ex) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Không thể đọc dữ liệu tệp video.");
        }

        String ext = "video/webm".equalsIgnoreCase(contentType) ? "webm" : "mp4";
        validateDuration(bytes, ext);
        String sha256 = sha256Hex(bytes);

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
            throw new ApiException(ErrorCode.EXT_STORAGE_UNAVAILABLE, "Không thể lưu video lên kho lưu trữ.");
        }

        ChatMessageDocument doc = new ChatMessageDocument();
        doc.setId(msgId);
        doc.setRoomId(roomId.toString());
        doc.setSenderId(senderId.toString());
        doc.setMessageType(MessageType.VIDEO);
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

        if (sender.getTrustScore() >= 50) {
            messagingTemplate.convertAndSend(
                    "/topic/room." + roomId,
                    (Object) Map.of("eventType", "NEW_MESSAGE_PENDING", "messageId", msgId, "senderId", senderId.toString(), "mediaType", "VIDEO")
            );
        }

        String activeVersion = modelVersionRepository.findByIsActiveTrue()
                .map(mv -> mv.getVersionTag())
                .orElse("v1.0.0");

        ModerationJobDto job = new ModerationJobDto(
                msgId,
                roomId.toString(),
                senderId.toString(),
                "VIDEO",
                fullObjectKey,
                sender.getTrustScore(),
                activeVersion,
                loadGlobalConfigDto()
        );
        byte[] payload = objectMapper.writeValueAsBytes(job);
        rabbitTemplate.send(
                RabbitMqConfig.MOD_EXCHANGE,
                RabbitMqConfig.RK_VIDEO,
                MessageBuilder.withBody(payload).setContentType(MessageProperties.CONTENT_TYPE_JSON).build()
        );

        return Map.of("messageId", msgId, "moderationStatus", ModerationStatus.PENDING.name());
    }

    /**
     * Chặn video dài quá giới hạn trước khi lưu MinIO. Không đo được thời lượng thì từ chối, không cho qua.
     *
     * <p>WEBM do trình duyệt ghi (MediaRecorder) thường thiếu {@code duration} trong header dù hợp lệ,
     * nên trường hợp này được đo lại theo mốc thời gian của từng gói hình.
     */
    private void validateDuration(byte[] bytes, String ext) {
        Path tempFile = null;
        try {
            tempFile = Files.createTempFile("aegis-probe-", "." + ext);
            Files.write(tempFile, bytes);

            OptionalDouble duration = parseSeconds(runFfprobe(tempFile, "-show_entries", "format=duration")).max();
            if (duration.isEmpty()) {
                double[] packetTimes = parseSeconds(runFfprobe(
                        tempFile, "-select_streams", "v:0", "-show_entries", "packet=pts_time")).toArray();
                if (packetTimes.length == 0) {
                    throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Không đọc được thời lượng video, tệp có thể bị hỏng.");
                }
                duration = OptionalDouble.of(
                        Arrays.stream(packetTimes).max().getAsDouble() - Arrays.stream(packetTimes).min().getAsDouble());
            }
            if (duration.getAsDouble() > maxDurationSec) {
                throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Thời lượng video vượt quá giới hạn " + maxDurationSec + " giây.");
            }
        } catch (IOException ex) {
            log.error("Không chạy được ffprobe để đo thời lượng video. Kiểm tra máy chủ đã cài FFmpeg chưa.", ex);
            throw new ApiException(ErrorCode.EXT_AI_SERVICE_UNAVAILABLE, "Máy chủ tạm thời không kiểm tra được video, vui lòng thử lại sau.");
        } finally {
            if (tempFile != null) {
                try { Files.deleteIfExists(tempFile); } catch (IOException ignored) {}
            }
        }
    }

    /**
     * Chạy {@code ffprobe} và trả về stdout. Tách riêng để unit test giả lập được kết quả đo.
     *
     * @throws IOException  khi máy chủ thiếu ffprobe hoặc ffprobe chạy quá 10 giây
     * @throws ApiException 400 khi ffprobe báo tệp hỏng
     */
    protected String runFfprobe(Path video, String... options) throws IOException {
        List<String> command = new ArrayList<>(List.of("ffprobe", "-v", "error"));
        command.addAll(List.of(options));
        command.addAll(List.of("-of", "csv=p=0", video.toAbsolutePath().toString()));

        // Ghi stdout ra tệp: danh sách gói hình có thể đầy bộ đệm pipe và làm ffprobe treo.
        Path output = Files.createTempFile("aegis-probe-", ".txt");
        try {
            Process proc = new ProcessBuilder(command)
                    .redirectOutput(output.toFile())
                    .redirectError(ProcessBuilder.Redirect.DISCARD)
                    .start();
            if (!proc.waitFor(10, TimeUnit.SECONDS)) {
                proc.destroyForcibly().waitFor();
                throw new IOException("ffprobe quá thời gian 10 giây");
            }
            if (proc.exitValue() != 0) {
                throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Tệp video bị hỏng hoặc không đúng định dạng.");
            }
            return Files.readString(output);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IOException("Bị ngắt khi đang chạy ffprobe", ex);
        } finally {
            Files.deleteIfExists(output);
        }
    }

    /** Đọc các giá trị giây từ stdout của ffprobe, bỏ qua dòng trống và {@code N/A}. */
    private static DoubleStream parseSeconds(String ffprobeOutput) {
        return ffprobeOutput.lines()
                .map(line -> line.replace(",", "").trim())
                .filter(line -> line.matches("-?\\d+(\\.\\d+)?"))
                .mapToDouble(Double::parseDouble);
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
