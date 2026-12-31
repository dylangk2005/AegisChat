package com.aegischat.auth;

import com.aegischat.common.dto.AuthDtos.*;
import com.aegischat.common.mapper.UserMapper;
import com.aegischat.config.JwtTokenProvider;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * REST Controller quản lý hồ sơ cá nhân, bật/tắt khiên bảo vệ và tìm kiếm người dùng.
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/users")
public class UserShieldController {

    private final AuthService authService;
    private final AvatarService avatarService;
    private final UserSearchService userSearchService;
    private final AuthCookieHelper authCookieHelper;
    private final JwtTokenProvider jwtTokenProvider;
    private final UserMapper userMapper;

    /** Lấy hồ sơ người dùng đang đăng nhập từ JWT principal. */
    @GetMapping("/me")
    public ResponseEntity<UserProfileDto> me(@AuthenticationPrincipal JwtClaims claims) {
        return ResponseEntity.ok(authService.getProfile(claims.userId()));
    }

    /** Bật/tắt Khiên cá nhân (chặn 403 đối với tài khoản MINOR ở tầng Service). */
    @PatchMapping("/me/shield")
    public ResponseEntity<UserProfileDto> updateShield(
            @AuthenticationPrincipal JwtClaims claims,
            @Valid @RequestBody UpdateShieldRequest request
    ) {
        return ResponseEntity.ok(authService.updateShield(claims.userId(), request.personalShield()));
    }

    /** Cập nhật tên hiển thị của tài khoản đang đăng nhập (ngày sinh luôn khóa chỉ đọc). */
    @PatchMapping("/me/profile")
    public ResponseEntity<UserProfileDto> updateProfile(
            @AuthenticationPrincipal JwtClaims claims,
            @Valid @RequestBody UpdateProfileRequest request
    ) {
        return ResponseEntity.ok(authService.updateProfile(claims.userId(), request.displayName()));
    }

    /** Đổi mật khẩu, thu hồi các phiên thiết bị cũ và xoay vòng token cho phiên hiện tại. */
    @PostMapping("/me/password")
    public ResponseEntity<AuthResponse> changePassword(
            @AuthenticationPrincipal JwtClaims claims,
            @CookieValue(name = AuthCookieHelper.REFRESH_COOKIE_NAME, required = false) String refreshCookie,
            @Valid @RequestBody ChangePasswordRequest request,
            HttpServletResponse response
    ) {
        boolean rememberMe = false;
        if (refreshCookie != null && !refreshCookie.isBlank()) {
            try {
                rememberMe = jwtTokenProvider.parseAndVerify(refreshCookie).rememberMe();
            } catch (Exception ignored) {
                rememberMe = false;
            }
        }
        AuthResponse rotated = authService.changePassword(
                claims.userId(),
                request.currentPassword(),
                request.newPassword(),
                rememberMe
        );
        authCookieHelper.writeRefreshCookie(response, rotated.refreshToken(), rememberMe);
        return ResponseEntity.ok(new AuthResponse(rotated.accessToken(), null, rotated.userProfile()));
    }

    /** Tải lên ảnh đại diện mới sau khi kiểm duyệt AI đạt SAFE. */
    @PostMapping(value = "/me/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<UserProfileDto> uploadAvatar(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestPart("file") MultipartFile file
    ) {
        return ResponseEntity.ok(avatarService.uploadAvatar(claims.userId(), file));
    }

    /** Xóa ảnh đại diện hiện tại để quay về avatar chữ cái mặc định. */
    @DeleteMapping("/me/avatar")
    public ResponseEntity<UserProfileDto> deleteAvatar(@AuthenticationPrincipal JwtClaims claims) {
        return ResponseEntity.ok(avatarService.deleteAvatar(claims.userId()));
    }

    /** Phục vụ ảnh đại diện đã duyệt SAFE trực tiếp cho thẻ {@code <img>}. */
    @GetMapping("/{id}/avatar")
    public ResponseEntity<byte[]> getAvatar(@PathVariable UUID id) {
        AvatarService.AvatarBinary binary = avatarService.loadAvatar(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(binary.contentType()))
                .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePublic())
                .body(binary.bytes());
    }

    /** Tìm kiếm tài khoản active theo tên hiển thị hoặc username (hỗ trợ bỏ '@', không dấu, ưu tiên bạn bè). */
    @GetMapping("/search")
    public ResponseEntity<List<UserSearchItemDto>> search(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestParam(value = "q", defaultValue = "") String keyword
    ) {
        return ResponseEntity.ok(userSearchService.searchUsers(claims.userId(), keyword));
    }
}
