package com.aegischat.admin;

import com.aegischat.auth.UserRepository;
import com.aegischat.common.dto.AdminDtos.AiGlobalConfigDto;
import com.aegischat.common.dto.AdminDtos.AuditLogDto;
import com.aegischat.common.dto.AdminDtos.ModelVersionDto;
import com.aegischat.common.entity.AiGlobalConfigEntity;
import com.aegischat.common.entity.ModelVersionEntity;
import com.aegischat.common.entity.TrainingSampleEntity;
import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountStatus;
import com.aegischat.common.enums.AccountType;
import com.aegischat.common.enums.DeployStatus;
import com.aegischat.common.enums.PersonalShield;
import com.aegischat.common.enums.Role;
import com.aegischat.common.exception.ApiException;
import com.aegischat.common.mapper.AdminMapper;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

/**
 * Nghiệp vụ quản trị cấp cao cho Super Admin: tạo Admin, cấu hình ngưỡng AI toàn cục,
 * kích hoạt Active Learning retrain, rollback phiên bản model và xem nhật ký kiểm toán.
 *
 * <p>Giao tiếp đồng bộ sang {@code ai-service} qua header bảo mật {@code X-Internal-Api-Key}.
 */
@Slf4j
@Service
public class SuperAdminService {

    private final UserRepository userRepository;
    private final AiGlobalConfigRepository configRepository;
    private final ModelVersionRepository modelVersionRepository;
    private final TrainingSampleRepository trainingSampleRepository;
    private final AuditLogRepository auditLogRepository;
    private final AuditLogService auditLogService;
    private final PasswordEncoder passwordEncoder;
    private final AdminMapper adminMapper;
    private final RestClient restClient;
    private final String internalApiKey;

    public SuperAdminService(
            UserRepository userRepository,
            AiGlobalConfigRepository configRepository,
            ModelVersionRepository modelVersionRepository,
            TrainingSampleRepository trainingSampleRepository,
            AuditLogRepository auditLogRepository,
            AuditLogService auditLogService,
            PasswordEncoder passwordEncoder,
            AdminMapper adminMapper,
            @Value("${aegis.ai-service.url:http://localhost:8090}") String aiServiceUrl,
            @Value("${aegis.ai-service.internal-api-key}") String internalApiKey
    ) {
        this.userRepository = userRepository;
        this.configRepository = configRepository;
        this.modelVersionRepository = modelVersionRepository;
        this.trainingSampleRepository = trainingSampleRepository;
        this.auditLogRepository = auditLogRepository;
        this.auditLogService = auditLogService;
        this.passwordEncoder = passwordEncoder;
        this.adminMapper = adminMapper;
        this.restClient = RestClient.builder().baseUrl(aiServiceUrl).build();
        this.internalApiKey = internalApiKey;
    }

    /** Tạo tài khoản kiểm duyệt viên mới (role {@code ADMIN}) và ghi audit log. */
    @Transactional
    public Map<String, Object> createAdmin(
            UUID actorId,
            Role actorRole,
            String username,
            String email,
            String password,
            String displayName
    ) {
        UserEntity admin = UserEntity.builder()
                .username(username)
                .displayName(displayName != null ? displayName : username)
                .email(email)
                .passwordHash(passwordEncoder.encode(password))
                .dateOfBirth(LocalDate.of(1995, 1, 1))
                .accountType(AccountType.ADULT)
                .role(Role.ADMIN)
                .personalShield(PersonalShield.ON)
                .accountStatus(AccountStatus.GOOD)
                .build();
        UserEntity saved = userRepository.save(admin);

        auditLogService.record(actorId, actorRole, "ADMIN_MANAGE", saved.getId().toString(),
                Map.of("username", saved.getUsername()));
        return Map.of("id", saved.getId(), "username", saved.getUsername(), "role", saved.getRole());
    }

    /** Lấy cấu hình ngưỡng AI toàn cục hiện hành. */
    @Transactional(readOnly = true)
    public AiGlobalConfigDto getGlobalConfig() {
        AiGlobalConfigEntity cfg = configRepository.findAll().stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "AI global config not found."));
        return adminMapper.toAiGlobalConfigDto(cfg);
    }

    /** Cập nhật ngưỡng làm mờ/chặn và trọng số bất định toàn cục, kèm ghi nhận người sửa. */
    @Transactional
    public AiGlobalConfigDto updateGlobalConfig(
            UUID actorId,
            Role actorRole,
            BigDecimal baseThetaBlur,
            BigDecimal baseThetaBlock,
            BigDecimal uncertaintyEntropyTau,
            BigDecimal uncertaintyMarginTau,
            Map<String, Object> classSeverityWeights
    ) {
        AiGlobalConfigEntity cfg = configRepository.findAll().stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "AI global config not found."));
        if (baseThetaBlur != null) cfg.setBaseThetaBlur(baseThetaBlur);
        if (baseThetaBlock != null) cfg.setBaseThetaBlock(baseThetaBlock);
        if (uncertaintyEntropyTau != null) cfg.setUncertaintyEntropyTau(uncertaintyEntropyTau);
        if (uncertaintyMarginTau != null) cfg.setUncertaintyMarginTau(uncertaintyMarginTau);
        if (classSeverityWeights != null) cfg.setClassSeverityWeights(classSeverityWeights);
        cfg.setUpdatedBy(actorId);
        cfg.setUpdatedAt(Instant.now());
        AiGlobalConfigEntity saved = configRepository.save(cfg);

        auditLogService.record(actorId, actorRole, "UPDATE_CONFIG", saved.getId().toString(),
                Map.of("baseThetaBlur", saved.getBaseThetaBlur(), "baseThetaBlock", saved.getBaseThetaBlock()));
        return adminMapper.toAiGlobalConfigDto(saved);
    }

    /** Liệt kê lịch sử các phiên bản mô hình AI (mới nhất trước). */
    @Transactional(readOnly = true)
    public List<ModelVersionDto> listModels() {
        return modelVersionRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(adminMapper::toModelVersionDto)
                .toList();
    }

    /**
     * Kích hoạt luồng Live Head-Retrain trên {@code ai-service} từ các mẫu {@code READY_FOR_TRAIN}.
     *
     * <p>Chỉ cập nhật model active và đánh dấu mẫu {@code TRAINED} khi ai-service trả {@code status = DEPLOYED}.
     */
    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> retrain(UUID actorId, Role actorRole, String requestedTag) {
        // [Bước 1] Gom toàn bộ mẫu Active Learning đang chờ train từ PostgreSQL
        List<TrainingSampleEntity> ready = trainingSampleRepository.findByStatusOrderByCreatedAtAsc("READY_FOR_TRAIN");
        String targetTag = (requestedTag != null && !requestedTag.isBlank())
                ? requestedTag
                : "v1." + (modelVersionRepository.count()) + ".0";

        List<Map<String, Object>> samplePayloads = ready.stream()
                .map(s -> Map.<String, Object>of(
                        "sampleId", s.getId().toString(),
                        "objectKey", s.getMediaObjectKey(),
                        "groundTruthLabel", s.getGroundTruthLabel(),
                        "sampleWeight", s.getSampleWeight()
                ))
                .toList();

        // [Bước 2] [SECURITY] Gọi sang ai-service bằng X-Internal-Api-Key để train head + kiểm tra quality gate
        Map<String, Object> aiResp = restClient.post()
                .uri("/internal/v1/retrain")
                .header("X-Internal-Api-Key", internalApiKey)
                .body(Map.of("targetVersionTag", targetTag, "samples", samplePayloads))
                .retrieve()
                .body(Map.class);

        // [Bước 3] Nếu đạt quality gate (DEPLOYED) -> chuyển active model và đánh dấu các mẫu đã dùng
        if (aiResp != null && "DEPLOYED".equals(aiResp.get("status"))) {
            modelVersionRepository.findByIsActiveTrue().ifPresent(prev -> {
                prev.setActive(false);
                modelVersionRepository.save(prev);
            });
            ModelVersionEntity mv = ModelVersionEntity.builder()
                    .versionTag(String.valueOf(aiResp.get("versionTag")))
                    .onnxObjectKey(String.valueOf(aiResp.get("onnxObjectKey")))
                    .pthObjectKey(aiResp.get("pthObjectKey") != null ? String.valueOf(aiResp.get("pthObjectKey")) : null)
                    .coreSampleCount(((Number) aiResp.get("coreSampleCount")).intValue())
                    .newSampleCount(((Number) aiResp.get("newSampleCount")).intValue())
                    .macroF1Score(new BigDecimal(String.valueOf(aiResp.get("macroF1Score"))))
                    .falsePositiveRate(new BigDecimal(String.valueOf(aiResp.get("falsePositiveRate"))))
                    .avgLatencyMs(new BigDecimal(String.valueOf(aiResp.get("avgLatencyMs"))))
                    .confusionMatrix((Map<String, Object>) aiResp.get("confusionMatrix"))
                    .isActive(true)
                    .deployStatus(DeployStatus.DEPLOYED)
                    .triggeredBy(actorId)
                    .build();
            ModelVersionEntity savedMv = modelVersionRepository.save(mv);

            for (TrainingSampleEntity s : ready) {
                s.setStatus("TRAINED");
                s.setTrainedInVersionId(savedMv.getId());
            }
            trainingSampleRepository.saveAll(ready);
        }

        // [Bước 4] Ghi audit log bất kể kết quả DEPLOYED hay REJECTED
        auditLogService.record(actorId, actorRole, "RETRAIN", targetTag, aiResp != null ? aiResp : Map.of());
        log.info("Retrain finished targetTag={} result={}", targetTag, aiResp != null ? aiResp.get("status") : "null");
        return aiResp != null ? aiResp : Map.of();
    }

    /**
     * Rollback phiên bản mô hình AI về {@code versionId} cũ và ra lệnh nóng {@code /internal/v1/reload}.
     */
    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> rollback(UUID actorId, Role actorRole, UUID versionId) {
        // [Bước 1] Tìm phiên bản mục tiêu và hạ trạng thái bản đang chạy sang ROLLED_BACK
        ModelVersionEntity target = modelVersionRepository.findById(versionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Model version not found."));

        modelVersionRepository.findByIsActiveTrue().ifPresent(curr -> {
            curr.setActive(false);
            curr.setDeployStatus(DeployStatus.ROLLED_BACK);
            modelVersionRepository.save(curr);
        });
        target.setActive(true);
        target.setDeployStatus(DeployStatus.DEPLOYED);
        modelVersionRepository.save(target);

        // [Bước 2] Yêu cầu ai-service tải lại file ONNX & .pth tương ứng mà không cần restart container
        Map<String, Object> reloadPayload = Map.of(
                "versionTag", target.getVersionTag(),
                "onnxObjectKey", target.getOnnxObjectKey(),
                "pthObjectKey", target.getPthObjectKey() != null ? target.getPthObjectKey() : ""
        );
        Map<String, Object> reloadResp = restClient.post()
                .uri("/internal/v1/reload")
                .header("X-Internal-Api-Key", internalApiKey)
                .body(reloadPayload)
                .retrieve()
                .body(Map.class);

        auditLogService.record(actorId, actorRole, "ROLLBACK", target.getVersionTag(), reloadPayload);
        return reloadResp != null ? reloadResp : Map.of("status", "RELOADED", "versionTag", target.getVersionTag());
    }

    /** Lấy 200 bản ghi nhật ký kiểm toán gần nhất. */
    @Transactional(readOnly = true)
    public List<AuditLogDto> listAuditLogs() {
        return auditLogRepository.findTop200ByOrderByCreatedAtDesc().stream()
                .map(adminMapper::toAuditLogDto)
                .toList();
    }
}
