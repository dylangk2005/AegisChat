package com.aegischat.admin;

import com.aegischat.common.dto.AdminDtos.AiGlobalConfigDto;
import com.aegischat.common.dto.AdminDtos.AuditLogDto;
import com.aegischat.common.dto.AdminDtos.ModelVersionDto;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * REST Controller chỉ dành cho {@code SUPER_ADMIN}: quản lý Admin, ngưỡng AI, retrain/rollback model và audit log.
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/super-admin")
public class SuperAdminController {

    private final SuperAdminService superAdminService;

    public record CreateAdminRequest(String username, String email, String password, String displayName) {}

    public record UpdateGlobalConfigRequest(
            BigDecimal baseThetaBlur,
            BigDecimal baseThetaBlock,
            BigDecimal uncertaintyEntropyTau,
            BigDecimal uncertaintyMarginTau,
            Map<String, Object> classSeverityWeights
    ) {}

    public record TriggerRetrainRequest(String targetVersionTag) {}

    public record UpdateSampleLabelRequest(String groundTruthLabel) {}

    /** Tạo tài khoản kiểm duyệt viên mới (role {@code ADMIN}). */
    @PostMapping("/admins")
    public ResponseEntity<Map<String, Object>> createAdmin(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestBody CreateAdminRequest req
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(superAdminService.createAdmin(
                claims.userId(), claims.role(), req.username(), req.email(), req.password(), req.displayName()
        ));
    }

    /** Đọc cấu hình ngưỡng AI toàn cục. */
    @GetMapping("/ai/config")
    public ResponseEntity<AiGlobalConfigDto> getConfig() {
        return ResponseEntity.ok(superAdminService.getGlobalConfig());
    }

    /** Cập nhật cấu hình ngưỡng AI toàn cục. */
    @PutMapping("/ai/config")
    public ResponseEntity<AiGlobalConfigDto> updateConfig(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestBody UpdateGlobalConfigRequest req
    ) {
        return ResponseEntity.ok(superAdminService.updateGlobalConfig(
                claims.userId(),
                claims.role(),
                req.baseThetaBlur(),
                req.baseThetaBlock(),
                req.uncertaintyEntropyTau(),
                req.uncertaintyMarginTau(),
                req.classSeverityWeights()
        ));
    }

    /** Liệt kê lịch sử phiên bản mô hình AI. */
    @GetMapping("/ai/models")
    public ResponseEntity<List<ModelVersionDto>> listModels() {
        return ResponseEntity.ok(superAdminService.listModels());
    }

    /** Liệt kê toàn bộ mẫu huấn luyện đang chờ ({@code READY_FOR_TRAIN}) kèm URL xem trước từ MinIO. */
    @GetMapping("/ai/samples")
    public ResponseEntity<List<Map<String, Object>>> listSamples() {
        return ResponseEntity.ok(superAdminService.listReadyTrainingSamples());
    }

    /** Thống kê số lượng mẫu huấn luyện đang chờ ({@code READY_FOR_TRAIN}). */
    @GetMapping("/ai/samples/summary")
    public ResponseEntity<Map<String, Object>> getSamplesSummary() {
        return ResponseEntity.ok(superAdminService.getTrainingSamplesSummary());
    }

    /** Đổi nhãn chuẩn của một mẫu đang chờ huấn luyện. */
    @PatchMapping("/ai/samples/{sampleId}")
    public ResponseEntity<Map<String, Object>> updateSampleLabel(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID sampleId,
            @RequestBody UpdateSampleLabelRequest req
    ) {
        return ResponseEntity.ok(superAdminService.updateTrainingSampleLabel(
                claims.userId(), claims.role(), sampleId, req.groundTruthLabel()
        ));
    }

    /** Gỡ một mẫu khỏi hàng chờ huấn luyện. */
    @DeleteMapping("/ai/samples/{sampleId}")
    public ResponseEntity<Map<String, Object>> deleteSample(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID sampleId
    ) {
        return ResponseEntity.ok(superAdminService.deleteTrainingSample(
                claims.userId(), claims.role(), sampleId
        ));
    }

    /** Cho phép SuperAdmin tải trực tiếp ảnh kèm nhãn chuẩn vào hàng chờ huấn luyện lại. */
    @PostMapping(value = "/ai/samples", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> uploadSamples(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestParam("files") List<MultipartFile> files,
            @RequestParam("groundTruthLabel") String groundTruthLabel,
            @RequestParam(defaultValue = "1.50") BigDecimal sampleWeight
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                superAdminService.uploadManualSamples(
                        claims.userId(), claims.role(), files, groundTruthLabel, sampleWeight
                )
        );
    }

    /** Kích hoạt huấn luyện lại head của model trên {@code ai-service}. */
    @PostMapping("/ai/retrain")
    public ResponseEntity<Map<String, Object>> retrain(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestBody(required = false) TriggerRetrainRequest req
    ) {
        String tag = req != null ? req.targetVersionTag() : null;
        return ResponseEntity.ok(superAdminService.retrain(claims.userId(), claims.role(), tag));
    }

    /** Rollback sang phiên bản mô hình trước đó. */
    @PostMapping("/ai/rollback/{versionId}")
    public ResponseEntity<Map<String, Object>> rollback(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID versionId
    ) {
        return ResponseEntity.ok(superAdminService.rollback(claims.userId(), claims.role(), versionId));
    }

    /** Xem 200 bản ghi nhật ký kiểm toán mới nhất. */
    @GetMapping("/audit-logs")
    public ResponseEntity<List<AuditLogDto>> auditLogs() {
        return ResponseEntity.ok(superAdminService.listAuditLogs());
    }
}
