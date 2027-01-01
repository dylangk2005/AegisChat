package com.aegischat.media.video;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.ModerationStatus;
import com.aegischat.common.enums.Role;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import com.aegischat.room.ChatMessageRepository;
import com.aegischat.room.RoomService;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MinioClient;
import io.minio.http.Method;
import java.net.URI;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Cổng phát video/media có kiểm soát quyền truy cập nghiêm ngặt (F10, zone Nam).
 *
 * <p>Bất biến bảo mật: chặn 403 mọi USER thường đối với media {@code BLOCKED}, và chặn 403 tài khoản
 * {@code MINOR} đối với mọi media chưa được duyệt {@code SAFE}/{@code OVERRIDDEN_SAFE}.
 */
@RestController
@RequestMapping("/api/v1/messages/media")
public class VideoStreamController {

    private final ChatMessageRepository chatMessageRepository;
    private final UserRepository userRepository;
    private final RoomService roomService;
    private final MinioClient minioClient;
    private final String rawBucket;

    public VideoStreamController(
            ChatMessageRepository chatMessageRepository,
            UserRepository userRepository,
            RoomService roomService,
            @Qualifier("minioPresignClient") MinioClient minioClient,
            @Value("${aegis.minio.bucket-raw-media:raw-media}") String rawBucket
    ) {
        this.chatMessageRepository = chatMessageRepository;
        this.userRepository = userRepository;
        this.roomService = roomService;
        this.minioClient = minioClient;
        this.rawBucket = rawBucket;
    }

    @GetMapping("/{messageId}/stream")
    public ResponseEntity<Void> streamMedia(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable String messageId
    ) {
        ChatMessageDocument doc = chatMessageRepository.findById(messageId)
                .orElseThrow(() -> new ApiException(ErrorCode.ROOM_MESSAGE_NOT_FOUND, "Không tìm thấy tin nhắn phương tiện."));

        UserEntity caller = userRepository.findById(claims.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.AUTH_UNAUTHORIZED, "Không tìm thấy người dùng."));

        // [Bước 1] Kiểm tra thành viên phòng đối với người dùng thường (Admin có quyền duyệt toàn cục)
        boolean isAdmin = caller.getRole() == Role.ADMIN || caller.getRole() == Role.SUPER_ADMIN;
        if (!isAdmin) {
            roomService.assertRoomMember(UUID.fromString(doc.getRoomId()), caller.getId());
        }

        // [Bước 2] [SECURITY] Chặn stream nếu BLOCKED hoặc người xem là MINOR mà media chưa SAFE
        ModerationStatus status = doc.getModerationStatus();
        boolean isBlocked = status == ModerationStatus.BLOCKED || status == ModerationStatus.OVERRIDDEN_BLOCKED;
        boolean isSafe = status == ModerationStatus.SAFE || status == ModerationStatus.OVERRIDDEN_SAFE;

        if (!isAdmin && isBlocked) {
            throw new ApiException(ErrorCode.MEDIA_UNAVAILABLE, "Nội dung vi phạm không thể phát trực tuyến.");
        }
        if (!isAdmin && caller.getAccountType() == AccountType.MINOR && !isSafe) {
            throw new ApiException(ErrorCode.MEDIA_UNAVAILABLE, "Tài khoản chưa đủ tuổi không thể xem nội dung chưa duyệt an toàn.");
        }

        if (doc.getMediaPayload() == null || doc.getMediaPayload().get("raw_object_key") == null) {
            throw new ApiException(ErrorCode.MEDIA_NOT_FOUND, "Không tìm thấy tệp phương tiện.");
        }

        String rawKey = String.valueOf(doc.getMediaPayload().get("raw_object_key")).replaceFirst("^/+", "");
        String object = rawKey.startsWith(rawBucket + "/") ? rawKey.substring(rawBucket.length() + 1) : rawKey;

        try {
            String presigned = minioClient.getPresignedObjectUrl(
                    GetPresignedObjectUrlArgs.builder()
                            .method(Method.GET)
                            .bucket(rawBucket)
                            .object(object)
                            .expiry(15, TimeUnit.MINUTES)
                            .build()
            );
            return ResponseEntity.status(HttpStatus.FOUND)
                    .header(HttpHeaders.LOCATION, URI.create(presigned).toString())
                    .build();
        } catch (Exception ex) {
            throw new ApiException(ErrorCode.EXT_STORAGE_UNAVAILABLE, "Không thể tạo đường dẫn phát trực tuyến.");
        }
    }
}
