package com.aegischat.auth;

import com.aegischat.common.dto.AuthDtos.*;
import com.aegischat.common.mapper.UserMapper;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * REST Controller quản lý hồ sơ cá nhân, bật/tắt khiên bảo vệ và tìm kiếm người dùng.
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/users")
public class UserShieldController {

    private final AuthService authService;
    private final UserRepository userRepository;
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

    /** Tìm kiếm tài khoản active theo từ khóa username (loại trừ chính người gọi). */
    @GetMapping("/search")
    public ResponseEntity<List<UserSearchItemDto>> search(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestParam("q") String keyword
    ) {
        List<UserSearchItemDto> results = userRepository.searchActiveByUsername(keyword).stream()
                .filter(u -> !u.getId().equals(claims.userId()))
                .map(userMapper::toSearchItemDto)
                .toList();
        return ResponseEntity.ok(results);
    }
}
