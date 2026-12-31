package com.aegischat.admin;

import com.aegischat.common.dto.AdminDtos.ModerationTicketDto;
import com.aegischat.common.enums.TicketStatus;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * REST Controller hàng chờ kiểm duyệt Admin ({@code /api/v1/admin/tickets}).
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/admin/tickets")
public class AdminTicketController {

    private final AdminTicketService ticketService;

    public record ResolveTicketRequest(
            @NotBlank String decision,
            @NotBlank String groundTruthLabel,
            String moderatorNote,
            boolean addToTraining
    ) {}

    /** Liệt kê danh sách phiếu kiểm duyệt theo trạng thái (tùy chọn). */
    @GetMapping
    public ResponseEntity<List<ModerationTicketDto>> list(@RequestParam(required = false) TicketStatus status) {
        return ResponseEntity.ok(ticketService.listTickets(status));
    }

    /** Xem chi tiết phiếu kèm ảnh gốc và bản đồ nhiệt Grad-CAM++ cho Admin. */
    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> detail(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID id
    ) {
        return ResponseEntity.ok(ticketService.getTicketDetail(id, claims.userId()));
    }

    /** Admin nhận xử lý phiếu đang chờ để khóa tránh trùng lặp. */
    @PostMapping("/{id}/claim")
    public ResponseEntity<ModerationTicketDto> claim(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID id
    ) {
        return ResponseEntity.ok(ticketService.claimTicket(id, claims.userId()));
    }

    /** Hủy nhận xử lý (hoặc SuperAdmin thu hồi) để đưa phiếu trở lại hàng chờ PENDING. */
    @PostMapping("/{id}/unclaim")
    public ResponseEntity<ModerationTicketDto> unclaim(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID id
    ) {
        return ResponseEntity.ok(ticketService.unclaimTicket(id, claims.userId(), claims.role()));
    }

    /** Chốt kết quả duyệt phiếu và đồng bộ sang MongoDB + TrustScore. */
    @PostMapping("/{id}/resolve")
    public ResponseEntity<ModerationTicketDto> resolve(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID id,
            @RequestBody ResolveTicketRequest req
    ) {
        return ResponseEntity.ok(ticketService.resolveTicket(
                id,
                claims.userId(),
                claims.role(),
                req.decision(),
                req.groundTruthLabel(),
                req.moderatorNote(),
                req.addToTraining()
        ));
    }
}
