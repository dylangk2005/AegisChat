package com.aegischat.sync;

import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.dto.ChatMessageViewDto;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.ModerationStatus;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MinioClient;
import io.minio.http.Method;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Bộ lọc bảo vệ phía server khi chuyển {@link ChatMessageDocument} thành {@link ChatMessageViewDto} (F02, L1-03).
 *
 * <p>Bất biến bảo mật (KHÔNG ĐƯỢC ĐƯA VÀO MAPSTRUCT):
 * <ul>
 *   <li>Trạng thái {@code BLOCKED}/{@code OVERRIDDEN_BLOCKED}: ép {@code mediaUrl = null} với mọi USER.</li>
 *   <li>Tài khoản {@code MINOR}: ép {@code mediaUrl = null} với mọi trạng thái khác {@code SAFE}/{@code OVERRIDDEN_SAFE}.</li>
 *   <li>Chỉ {@code ADMIN}/{@code SUPER_ADMIN} mới nhận {@code gradcamUrl} và {@code aiMetadata} đầy đủ.</li>
 * </ul>
 */
@Service
public class MediaAccessFilterService {

    public record DownloadLink(String downloadUrl, String fileName) {}

    private final MinioClient minioClient;
    private final String rawBucket;
    private final String gradcamBucket;
    private final String videoEvidenceBucket;

    public MediaAccessFilterService(MinioClient minioClient, String rawBucket, String gradcamBucket) {
        this(minioClient, rawBucket, gradcamBucket, "video-evidence-frames");
    }

    @Autowired
    public MediaAccessFilterService(
            @Qualifier("minioPresignClient") MinioClient minioClient,
            @Value("${aegis.minio.bucket-raw-media:raw-media}") String rawBucket,
            @Value("${aegis.minio.bucket-gradcam:gradcam-heatmaps}") String gradcamBucket,
            @Value("${aegis.minio.bucket-video-evidence:video-evidence-frames}") String videoEvidenceBucket
    ) {
        this.minioClient = minioClient;
        this.rawBucket = rawBucket;
        this.gradcamBucket = gradcamBucket;
        this.videoEvidenceBucket = videoEvidenceBucket;
    }

    /**
     * [SECURITY] Cắt quyền truy cập URL gốc/Grad-CAM và điền lý do thân thiện bằng tiếng Việt theo đối tượng người xem.
     */
    public ChatMessageViewDto toClientView(ChatMessageDocument doc, UserEntity viewer) {
        ModerationStatus status = doc.getModerationStatus();
        boolean isBlocked = status == ModerationStatus.BLOCKED || status == ModerationStatus.OVERRIDDEN_BLOCKED;
        boolean isSafe = status == ModerationStatus.SAFE || status == ModerationStatus.OVERRIDDEN_SAFE;
        // [SECURITY] Người dùng dưới 18 tuổi tuyệt đối không được nhận presigned URL của media chưa qua duyệt SAFE
        boolean isMinorRestricted = viewer.getAccountType() == AccountType.MINOR && !isSafe;

        String mediaUrl = null;
        String gradcamUrl = null;
        Map<String, Object> adminAiMeta = null;

        if (!isBlocked && !isMinorRestricted && doc.getMediaPayload() != null) {
            Object rawKey = doc.getMediaPayload().get("raw_object_key");
            if (rawKey != null) {
                mediaUrl = presign(rawBucket, String.valueOf(rawKey));
            }
        }

        if (viewer.getRole().name().contains("ADMIN") && doc.getAiMetadata() != null) {
            Object explainObj = doc.getAiMetadata().get("explainability");
            if (explainObj instanceof Map<?, ?> explainMap && explainMap.get("gradcam_object_key") != null) {
                gradcamUrl = presign(gradcamBucket, String.valueOf(explainMap.get("gradcam_object_key")));
            }
            adminAiMeta = enrichAdminAiMetadata(doc.getAiMetadata());
        }

        return new ChatMessageViewDto(
                doc.getId(),
                doc.getRoomId(),
                doc.getSenderId(),
                doc.getMessageType(),
                status,
                doc.getTextContent(),
                doc.getExtractedLinks(),
                mediaUrl,
                gradcamUrl,
                resolveFriendlyReason(doc),
                doc.getMediaPayload(),
                adminAiMeta,
                doc.getCreatedAt()
        );
    }

    private Map<String, Object> enrichAdminAiMetadata(Map<String, Object> source) {
        Map<String, Object> copy = new HashMap<>(source);
        Object vaObj = copy.get("video_analysis");
        if (vaObj instanceof Map<?, ?> vaMap) {
            Map<String, Object> vaCopy = new HashMap<>();
            vaMap.forEach((k, v) -> vaCopy.put(String.valueOf(k), v));
            Object segsObj = vaCopy.get("violated_segments");
            if (segsObj instanceof List<?> segList) {
                List<Map<String, Object>> enrichedSegs = new ArrayList<>(segList.size());
                for (Object item : segList) {
                    if (item instanceof Map<?, ?> segMap) {
                        Map<String, Object> segCopy = new HashMap<>();
                        segMap.forEach((k, v) -> segCopy.put(String.valueOf(k), v));
                        Object evKey = segCopy.get("evidence_frame_key");
                        if (evKey != null) {
                            segCopy.put("evidence_frame_url", presign(videoEvidenceBucket, String.valueOf(evKey)));
                        }
                        Object camKey = segCopy.get("gradcam_key");
                        if (camKey != null) {
                            segCopy.put("gradcam_url", presign(gradcamBucket, String.valueOf(camKey)));
                        }
                        enrichedSegs.add(segCopy);
                    }
                }
                vaCopy.put("violated_segments", enrichedSegs);
            }
            copy.put("video_analysis", vaCopy);
        }
        return copy;
    }

    public String resolveFriendlyReason(ChatMessageDocument doc) {
        if (doc.getAiMetadata() == null || doc.getAiMetadata().get("predicted_class") == null) {
            return null;
        }
        String label = String.valueOf(doc.getAiMetadata().get("predicted_class"));
        return switch (label) {
            case "Blood_Gore" -> "Bị ẩn vì có thể chứa cảnh máu me hoặc thương tích.";
            case "Weapon_Threat" -> "Bị ẩn vì có thể chứa hình ảnh vũ khí hoặc đe dọa.";
            case "Fighting_Assault" -> "Bị ẩn vì có thể chứa cảnh xô xát hoặc bạo lực.";
            default -> null;
        };
    }

    public Optional<DownloadLink> presignDownloadUrl(ChatMessageDocument doc, UserEntity viewer) {
        if (doc == null || viewer == null) {
            return Optional.empty();
        }
        ModerationStatus status = doc.getModerationStatus();
        boolean isBlocked = status == ModerationStatus.BLOCKED || status == ModerationStatus.OVERRIDDEN_BLOCKED;
        boolean isPending = status == ModerationStatus.PENDING;
        boolean isSafe = status == ModerationStatus.SAFE || status == ModerationStatus.OVERRIDDEN_SAFE;
        boolean isMinorRestricted = viewer.getAccountType() == AccountType.MINOR && !isSafe;

        if (isBlocked || isPending || isMinorRestricted || doc.getMediaPayload() == null) {
            return Optional.empty();
        }
        Object rawKeyObj = doc.getMediaPayload().get("raw_object_key");
        if (rawKeyObj == null) {
            return Optional.empty();
        }
        String rawKey = String.valueOf(rawKeyObj);
        String fileName = resolveSafeDownloadFileName(doc, rawKey);
        String url = presign(
                rawBucket,
                rawKey,
                5,
                Map.of("response-content-disposition", "attachment; filename=\"" + fileName + "\"")
        );
        return url != null ? Optional.of(new DownloadLink(url, fileName)) : Optional.empty();
    }

    private String resolveSafeDownloadFileName(ChatMessageDocument doc, String rawKey) {
        String candidate = null;
        if (doc.getMediaPayload() != null && doc.getMediaPayload().get("original_filename") != null) {
            candidate = String.valueOf(doc.getMediaPayload().get("original_filename")).trim();
        }
        if (candidate == null || candidate.isBlank()) {
            String normalizedKey = rawKey.replace('\\', '/');
            int lastSlash = normalizedKey.lastIndexOf('/');
            candidate = lastSlash >= 0 ? normalizedKey.substring(lastSlash + 1) : normalizedKey;
        }
        String sanitized = candidate.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (sanitized.isBlank() || sanitized.startsWith(".") || !sanitized.contains(".")) {
            String id = doc.getId() != null ? doc.getId() : "media";
            String shortId = id.substring(0, Math.min(8, id.length())).replaceAll("[^a-zA-Z0-9]", "");
            if (shortId.isBlank()) {
                shortId = "file";
            }
            return doc.getMessageType() == MessageType.VIDEO
                    ? "aegis-video-" + shortId + ".mp4"
                    : "aegis-image-" + shortId + ".jpg";
        }
        return sanitized;
    }

    private String presign(String defaultBucket, String key) {
        return presign(defaultBucket, key, 15, null);
    }

    private String presign(
            String defaultBucket,
            String key,
            int expiryMinutes,
            Map<String, String> extraQueryParams
    ) {
        try {
            String bucket = defaultBucket;
            String object = key.replaceFirst("^/+", "");
            if (object.startsWith(defaultBucket + "/")) {
                object = object.substring(defaultBucket.length() + 1);
            }
            GetPresignedObjectUrlArgs.Builder builder = GetPresignedObjectUrlArgs.builder()
                    .method(Method.GET)
                    .bucket(bucket)
                    .object(object)
                    .expiry(expiryMinutes, TimeUnit.MINUTES);
            if (extraQueryParams != null && !extraQueryParams.isEmpty()) {
                builder.extraQueryParams(extraQueryParams);
            }
            return minioClient.getPresignedObjectUrl(builder.build());
        } catch (Exception ex) {
            return null;
        }
    }
}
