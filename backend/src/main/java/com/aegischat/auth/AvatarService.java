package com.aegischat.auth;

import com.aegischat.common.dto.AuthDtos.UserProfileDto;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.common.mapper.UserMapper;
import io.minio.GetObjectArgs;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.multipart.MultipartFile;

/**
 * Nghiệp vụ quản lý ảnh đại diện người dùng:
 * <ul>
 *   <li>Xác thực kích thước (&le; 5 MB) và magic bytes (JPG/PNG/WebP).</li>
 *   <li>Kiểm duyệt đồng bộ qua AI Service ({@code /internal/v1/moderate/image}) — chỉ cho phép lưu khi {@code SAFE}.</li>
 *   <li>Lưu trữ an toàn trên MinIO ({@code raw-media/avatars/{userId}/{uuid}.{ext}}) và dọn ảnh cũ.</li>
 * </ul>
 */
@Slf4j
@Service
public class AvatarService {

    private static final long MAX_AVATAR_BYTES = 5L * 1024L * 1024L;

    public record AvatarBinary(byte[] bytes, String contentType) {}

    public record ValidatedImage(byte[] bytes, String extension, String contentType) {}

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final MinioClient minioClient;
    private final String rawBucket;
    private final RestClient restClient;
    private final String internalApiKey;

    @Autowired
    public AvatarService(
            UserRepository userRepository,
            UserMapper userMapper,
            MinioClient minioClient,
            @Value("${aegis.minio.bucket-raw-media:raw-media}") String rawBucket,
            @Value("${aegis.ai-service.url:http://localhost:8090}") String aiServiceUrl,
            @Value("${aegis.ai-service.internal-api-key}") String internalApiKey
    ) {
        this(userRepository, userMapper, minioClient, rawBucket,
                RestClient.builder()
                        .requestFactory(new JdkClientHttpRequestFactory(
                                HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build()))
                        .baseUrl(aiServiceUrl)
                        .build(),
                internalApiKey);
    }

    AvatarService(
            UserRepository userRepository,
            UserMapper userMapper,
            MinioClient minioClient,
            String rawBucket,
            RestClient restClient,
            String internalApiKey
    ) {
        this.userRepository = userRepository;
        this.userMapper = userMapper;
        this.minioClient = minioClient;
        this.rawBucket = rawBucket;
        this.restClient = restClient;
        this.internalApiKey = internalApiKey;
    }

    /** Kiểm tra kích thước (&le; 5 MB), magic bytes (JPG/PNG/WebP) và kiểm duyệt AI đồng bộ (fail-closed). */
    public ValidatedImage validateAndModerate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Vui lòng chọn một tệp ảnh hợp lệ.");
        }
        if (file.getSize() > MAX_AVATAR_BYTES) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Ảnh không được vượt quá 5 MB.");
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Không thể đọc dữ liệu ảnh tải lên.");
        }

        ValidatedImage detected = detectFormat(bytes);
        if (detected == null) {
            throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP.");
        }

        // [SECURITY] Fail-closed: chỉ cho lưu ảnh khi AI xác nhận SAFE
        moderateSynchronously(bytes);
        return detected;
    }

    /**
     * Tải best-effort ảnh đại diện từ Google ({@code *.googleusercontent.com}), kiểm tra magic bytes,
     * chạy AI kiểm duyệt đồng bộ ({@code SAFE}) rồi lưu lên MinIO. Trả về {@code null} nếu lỗi hoặc không an toàn
     * để không bao giờ chặn luồng đăng nhập Google.
     */
    public String tryImportGoogleAvatar(UUID userId, String pictureUrl) {
        if (userId == null || pictureUrl == null || pictureUrl.isBlank()) {
            return null;
        }
        try {
            URI uri = URI.create(pictureUrl.trim());
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
            String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
            if (!"https".equals(scheme) || !host.endsWith(".googleusercontent.com")) {
                return null;
            }

            HttpClient client = HttpClient.newBuilder()
                    .version(HttpClient.Version.HTTP_1_1)
                    .followRedirects(HttpClient.Redirect.NORMAL)
                    .connectTimeout(Duration.ofSeconds(4))
                    .build();
            HttpRequest request = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();
            HttpResponse<byte[]> response = client.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                return null;
            }
            byte[] bytes = response.body();
            if (bytes == null || bytes.length == 0 || bytes.length > MAX_AVATAR_BYTES) {
                return null;
            }
            ValidatedImage detected = detectFormat(bytes);
            if (detected == null) {
                return null;
            }
            // [SECURITY] Vẫn bắt buộc qua AI kiểm duyệt SAFE trước khi lưu ảnh đại diện
            moderateSynchronously(bytes);
            String objectName = "avatars/" + userId + "/" + UUID.randomUUID() + "." + detected.extension();
            return putImageObject(objectName, detected);
        } catch (Exception ex) {
            log.warn("Skipped importing Google avatar for userId={}: {}", userId, ex.getMessage());
            return null;
        }
    }

    /** Tải byte ảnh đã duyệt SAFE lên MinIO và trả về khóa {@code bucket/objectName}. */
    public String putImageObject(String objectName, ValidatedImage image) {
        try {
            minioClient.putObject(
                    PutObjectArgs.builder()
                            .bucket(rawBucket)
                            .object(objectName)
                            .stream(new ByteArrayInputStream(image.bytes()), image.bytes().length, -1)
                            .contentType(image.contentType())
                            .build()
            );
            return rawBucket + "/" + objectName;
        } catch (Exception ex) {
            log.error("Failed to upload image {} to MinIO", objectName, ex);
            throw new ApiException(ErrorCode.EXT_STORAGE_UNAVAILABLE, "Không thể lưu ảnh lên kho lưu trữ.");
        }
    }

    /** Xóa an toàn object ảnh cũ trên MinIO (chỉ xóa khi khớp prefix subpath bắt buộc). */
    public void removeObjectSafely(String oldKey, String requiredSubpath) {
        if (oldKey == null || !oldKey.contains(requiredSubpath)) {
            return;
        }
        String objectName = stripBucketPrefix(oldKey);
        try {
            minioClient.removeObject(
                    RemoveObjectArgs.builder().bucket(rawBucket).object(objectName).build()
            );
        } catch (Exception ex) {
            log.warn("Could not remove old image object {}: {}", objectName, ex.getMessage());
        }
    }

    /** Đọc byte ảnh đã duyệt SAFE từ MinIO để phục vụ trực tiếp cho thẻ {@code <img>}. */
    public AvatarBinary loadImageObject(String key) {
        if (key == null || key.isBlank()) {
            throw new ApiException(ErrorCode.MEDIA_NOT_FOUND, "Không tìm thấy ảnh đại diện.");
        }
        String objectName = stripBucketPrefix(key);
        try (InputStream in = minioClient.getObject(
                GetObjectArgs.builder().bucket(rawBucket).object(objectName).build()
        )) {
            byte[] bytes = in.readAllBytes();
            return new AvatarBinary(bytes, inferContentType(objectName));
        } catch (Exception ex) {
            log.warn("Failed to load image {} from MinIO: {}", objectName, ex.getMessage());
            throw new ApiException(ErrorCode.MEDIA_NOT_FOUND, "Không tìm thấy ảnh đại diện.");
        }
    }

    /** Tải lên ảnh đại diện mới sau khi kiểm tra định dạng thật và kiểm duyệt AI đồng bộ. */
    @Transactional
    public UserProfileDto uploadAvatar(UUID userId, MultipartFile file) {
        ValidatedImage image = validateAndModerate(file);

        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));

        String objectName = "avatars/" + userId + "/" + UUID.randomUUID() + "." + image.extension();
        String fullKey = putImageObject(objectName, image);

        String oldKey = user.getAvatarObjectKey();
        user.setAvatarObjectKey(fullKey);
        UserEntity saved = userRepository.save(user);

        removeObjectSafely(oldKey, "/avatars/");
        return userMapper.toProfileDto(saved);
    }

    /** Xóa ảnh đại diện hiện tại để quay về avatar chữ cái mặc định. */
    @Transactional
    public UserProfileDto deleteAvatar(UUID userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.USER_NOT_FOUND));

        String oldKey = user.getAvatarObjectKey();
        user.setAvatarObjectKey(null);
        UserEntity saved = userRepository.save(user);

        removeObjectSafely(oldKey, "/avatars/");
        return userMapper.toProfileDto(saved);
    }

    /** Tải byte ảnh đại diện SAFE từ MinIO để phục vụ trực tiếp cho thẻ {@code <img>}. */
    public AvatarBinary loadAvatar(UUID userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.MEDIA_NOT_FOUND, "Không tìm thấy ảnh đại diện."));
        return loadImageObject(user.getAvatarObjectKey());
    }

    @SuppressWarnings("unchecked")
    private void moderateSynchronously(byte[] bytes) {
        Map<String, Object> resp;
        try {
            resp = restClient.post()
                    .uri("/internal/v1/moderate/image")
                    .header("X-Internal-Api-Key", internalApiKey)
                    .contentType(MediaType.APPLICATION_OCTET_STREAM)
                    .body(bytes)
                    .retrieve()
                    .body(Map.class);
        } catch (RestClientException ex) {
            log.warn("AI service unavailable during avatar moderation: {}", ex.getMessage());
            throw new ApiException(
                    ErrorCode.EXT_AI_SERVICE_UNAVAILABLE,
                    "Hệ thống kiểm duyệt ảnh đang bận, vui lòng thử lại sau."
            );
        }

        if (resp == null || !"SAFE".equalsIgnoreCase(String.valueOf(resp.get("action")))) {
            throw new ApiException(
                    ErrorCode.MEDIA_POLICY_REJECTED,
                    "Ảnh đại diện chưa đạt chuẩn an toàn của hệ thống, vui lòng chọn ảnh khác."
            );
        }
    }

    private void deleteOldAvatarSafely(String oldKey) {
        if (oldKey == null || !oldKey.contains("/avatars/")) {
            return;
        }
        String objectName = stripBucketPrefix(oldKey);
        try {
            minioClient.removeObject(
                    RemoveObjectArgs.builder().bucket(rawBucket).object(objectName).build()
            );
        } catch (Exception ex) {
            log.warn("Could not remove old avatar object {}: {}", objectName, ex.getMessage());
        }
    }

    private String stripBucketPrefix(String key) {
        String clean = key.replaceFirst("^/+", "");
        if (clean.startsWith(rawBucket + "/")) {
            return clean.substring(rawBucket.length() + 1);
        }
        return clean;
    }

    private static String inferContentType(String objectName) {
        String lower = objectName.toLowerCase();
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".webp")) return "image/webp";
        return "image/jpeg";
    }

    private static ValidatedImage detectFormat(byte[] bytes) {
        if (bytes.length >= 3
                && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8
                && (bytes[2] & 0xFF) == 0xFF) {
            return new ValidatedImage(bytes, "jpg", "image/jpeg");
        }
        if (bytes.length >= 8
                && (bytes[0] & 0xFF) == 0x89
                && bytes[1] == 0x50
                && bytes[2] == 0x4E
                && bytes[3] == 0x47
                && bytes[4] == 0x0D
                && bytes[5] == 0x0A
                && bytes[6] == 0x1A
                && bytes[7] == 0x0A) {
            return new ValidatedImage(bytes, "png", "image/png");
        }
        if (bytes.length >= 12
                && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') {
            return new ValidatedImage(bytes, "webp", "image/webp");
        }
        return null;
    }
}
