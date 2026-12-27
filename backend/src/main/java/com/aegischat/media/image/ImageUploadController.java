package com.aegischat.media.image;

import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import com.aegischat.media.video.VideoModerationService;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * Cổng thống nhất {@code POST /api/v1/messages/media}, điều hướng {@code IMAGE} về {@link ImageModerationService}
 * (zone Tâm) và {@code VIDEO} về {@link VideoModerationService} (zone Nam).
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/messages")
public class ImageUploadController {

    private final ImageModerationService imageModerationService;
    private final VideoModerationService videoModerationService;

    /** Tiếp nhận file media multipart và trả {@code 202 Accepted} kèm {@code messageId} đang chờ AI quét. */
    @PostMapping("/media")
    public ResponseEntity<Map<String, Object>> uploadMedia(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestParam UUID roomId,
            @RequestParam String mediaType,
            @RequestParam("file") MultipartFile file
    ) {
        if ("IMAGE".equalsIgnoreCase(mediaType)) {
            return ResponseEntity.status(HttpStatus.ACCEPTED)
                    .body(imageModerationService.uploadImage(claims.userId(), roomId, file));
        }
        if ("VIDEO".equalsIgnoreCase(mediaType)) {
            return ResponseEntity.status(HttpStatus.ACCEPTED)
                    .body(videoModerationService.uploadVideo(claims.userId(), roomId, file));
        }
        throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Loại phương tiện không được hỗ trợ: " + mediaType);
    }
}
