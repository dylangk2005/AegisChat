package com.aegischat.admin;

import com.aegischat.config.JwtTokenProvider.JwtClaims;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * REST Controller quản trị người dùng cho Admin ({@code /api/v1/admin/users}).
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/admin/users")
public class AdminUserController {

    private final AdminUserService adminUserService;

    public record AdjustTrustRequest(int newTrustScore, boolean liftMediaRestriction, String reason) {}

    public record BanUserRequest(Integer durationHours, String reason) {}

    public record UnbanUserRequest(String reason) {}

    /** Liệt kê người dùng kèm điểm uy tín và trạng thái thật cho trang Quản trị. */
    @GetMapping
    public ResponseEntity<List<AdminUserService.AdminUserSummary>> listUsers(
            @RequestParam(defaultValue = "") String q
    ) {
        return ResponseEntity.ok(adminUserService.listUsers(q));
    }

    /** Cập nhật thủ công điểm uy tín của người dùng. */
    @PatchMapping("/{id}/trust-score")
    public ResponseEntity<Map<String, Object>> adjustTrustScore(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID id,
            @RequestBody AdjustTrustRequest req
    ) {
        return ResponseEntity.ok(adminUserService.adjustTrustScore(
                claims.userId(), claims.role(), id, req.newTrustScore(), req.liftMediaRestriction(), req.reason()
        ));
    }

    /** Khóa tài khoản tạm thời theo giờ hoặc khóa vĩnh viễn. */
    @PostMapping("/{id}/ban")
    public ResponseEntity<Map<String, Object>> ban(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID id,
            @RequestBody BanUserRequest req
    ) {
        return ResponseEntity.ok(adminUserService.banUser(
                claims.userId(), claims.role(), id, req.durationHours(), req.reason()
        ));
    }

    /** Mở khóa tài khoản bị ban và khôi phục trạng thái giám sát. */
    @PostMapping("/{id}/unban")
    public ResponseEntity<Map<String, Object>> unban(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID id,
            @RequestBody UnbanUserRequest req
    ) {
        return ResponseEntity.ok(adminUserService.unbanUser(
                claims.userId(), claims.role(), id, req.reason()
        ));
    }
}
