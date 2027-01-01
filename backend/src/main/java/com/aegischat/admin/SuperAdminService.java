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
import com.aegischat.common.exception.ErrorCode;
import com.aegischat.common.mapper.AdminMapper;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.http.Method;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartFile;

/**
 * Nghiệp vụ quản trị cấp cao cho Super Admin: tạo Admin, cấu hình ngưỡng AI toàn cục,
 * kích hoạt Active Learning retrain, rollback phiên bản model và xem nhật ký kiểm toán.
 *
 * <p>Giao tiếp đồng bộ sang {@code ai-service} qua header bảo mật {@code X-Internal-Api-Key}.
 */
@Slf4j
@Service
public class SuperAdminService {

    private static final int MIN_RETRAIN_SAMPLES = 10;
    private static final long MAX_SAMPLE_FILE_BYTES = 10L * 1024L * 1024L;
    private static final List<String> ALLOWED_LABELS = List.of("Safe", "Blood_Gore", "Weapon_Threat", "Fighting_Assault");
    private static final List<String> ALLOWED_SOURCES = List.of("APPEAL", "UNCERTAINTY_FLAG", "VIDEO_FRAME", "ADMIN_UPLOAD");
    private static final Set<String> ALLOWED_MIME_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

    private final UserRepository userRepository;
    private final AiGlobalConfigRepository configRepository;
    private final ModelVersionRepository modelVersionRepository;
    private final TrainingSampleRepository trainingSampleRepository;
    private final AuditLogRepository auditLogRepository;
    private final AuditLogService auditLogService;
    private final PasswordEncoder passwordEncoder;
    private final AdminMapper adminMapper;
    private final MinioClient minioClient;
    private final MinioClient minioPresignClient;
    private final String activeLearningBucket;
    private final String rawMediaBucket;
    private final String videoEvidenceBucket;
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
            MinioClient minioClient,
            @Qualifier("minioPresignClient") MinioClient minioPresignClient,
            @Value("${aegis.minio.bucket-active-learning:active-learning}") String activeLearningBucket,
            @Value("${aegis.minio.bucket-raw-media:raw-media}") String rawMediaBucket,
            @Value("${aegis.minio.bucket-video-evidence:video-evidence-frames}") String videoEvidenceBucket,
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
        this.minioClient = minioClient;
        this.minioPresignClient = minioPresignClient;
        this.activeLearningBucket = activeLearningBucket;
        this.rawMediaBucket = rawMediaBucket;
        this.videoEvidenceBucket = videoEvidenceBucket;
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(10_000);
        requestFactory.setReadTimeout(180_000);
        this.restClient = RestClient.builder()
                .baseUrl(aiServiceUrl)
                .requestFactory(requestFactory)
                .build();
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
                .orElseThrow(() -> new ApiException(ErrorCode.ADMIN_CONFIG_NOT_FOUND));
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
                .orElseThrow(() -> new ApiException(ErrorCode.ADMIN_CONFIG_NOT_FOUND));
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

    /** Liệt kê toàn bộ mẫu huấn luyện đang chờ ({@code READY_FOR_TRAIN}) kèm URL thumbnail ký tạm từ MinIO. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> listReadyTrainingSamples() {
        return trainingSampleRepository.findByStatusOrderByCreatedAtDesc("READY_FOR_TRAIN").stream()
                .map(s -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("id", s.getId());
                    row.put("ticketId", s.getTicketId());
                    row.put("mongoMessageId", s.getMongoMessageId());
                    row.put("mediaObjectKey", s.getMediaObjectKey());
                    row.put("previewUrl", presignSampleMedia(s.getMediaObjectKey(), s.getSampleSource()));
                    row.put("groundTruthLabel", s.getGroundTruthLabel());
                    row.put("sampleSource", s.getSampleSource());
                    row.put("sampleWeight", s.getSampleWeight());
                    row.put("status", s.getStatus());
                    row.put("createdAt", s.getCreatedAt());
                    return row;
                })
                .toList();
    }

    /** Đổi nhãn chuẩn của một mẫu đang chờ huấn luyện và trả về thống kê mới nhất. */
    @Transactional
    public Map<String, Object> updateTrainingSampleLabel(
            UUID actorId,
            Role actorRole,
            UUID sampleId,
            String groundTruthLabel
    ) {
        if (groundTruthLabel == null || !ALLOWED_LABELS.contains(groundTruthLabel)) {
            throw new ApiException(ErrorCode.COMMON_BAD_REQUEST, "Nhãn huấn luyện không hợp lệ: " + groundTruthLabel);
        }
        TrainingSampleEntity sample = trainingSampleRepository.findById(sampleId)
                .orElseThrow(() -> new ApiException(ErrorCode.COMMON_NOT_FOUND, "Không tìm thấy mẫu huấn luyện."));
        String oldLabel = sample.getGroundTruthLabel();
        sample.setGroundTruthLabel(groundTruthLabel);
        trainingSampleRepository.save(sample);

        auditLogService.record(
                actorId,
                actorRole,
                "UPDATE_TRAINING_SAMPLE",
                sampleId.toString(),
                Map.of("oldLabel", oldLabel, "groundTruthLabel", groundTruthLabel)
        );
        return getTrainingSamplesSummary();
    }

    /** Gỡ một mẫu bị duyệt/tải nhầm khỏi hàng chờ huấn luyện và trả về thống kê mới nhất. */
    @Transactional
    public Map<String, Object> deleteTrainingSample(UUID actorId, Role actorRole, UUID sampleId) {
        TrainingSampleEntity sample = trainingSampleRepository.findById(sampleId)
                .orElseThrow(() -> new ApiException(ErrorCode.COMMON_NOT_FOUND, "Không tìm thấy mẫu huấn luyện."));
        trainingSampleRepository.delete(sample);

        auditLogService.record(
                actorId,
                actorRole,
                "DELETE_TRAINING_SAMPLE",
                sampleId.toString(),
                Map.of("mediaObjectKey", sample.getMediaObjectKey(), "groundTruthLabel", sample.getGroundTruthLabel())
        );
        return getTrainingSamplesSummary();
    }

    private String presignSampleMedia(String mediaObjectKey, String sampleSource) {
        if (mediaObjectKey == null || mediaObjectKey.isBlank()) {
            return null;
        }
        try {
            String normalized = mediaObjectKey.replaceFirst("^/+", "");
            String bucket;
            String object;
            if (normalized.startsWith(rawMediaBucket + "/")) {
                bucket = rawMediaBucket;
                object = normalized.substring(rawMediaBucket.length() + 1);
            } else if (normalized.startsWith(activeLearningBucket + "/")) {
                bucket = activeLearningBucket;
                object = normalized.substring(activeLearningBucket.length() + 1);
            } else if (normalized.startsWith(videoEvidenceBucket + "/")) {
                bucket = videoEvidenceBucket;
                object = normalized.substring(videoEvidenceBucket.length() + 1);
            } else {
                bucket = "VIDEO_FRAME".equalsIgnoreCase(sampleSource) ? videoEvidenceBucket : rawMediaBucket;
                object = normalized;
            }
            return minioPresignClient.getPresignedObjectUrl(
                    GetPresignedObjectUrlArgs.builder()
                            .method(Method.GET)
                            .bucket(bucket)
                            .object(object)
                            .expiry(15, TimeUnit.MINUTES)
                            .build()
            );
        } catch (Exception ex) {
            log.warn("Failed to presign training sample media key={}: {}", mediaObjectKey, ex.getMessage());
            return null;
        }
    }

    /** Thống kê số lượng mẫu Active Learning đang chờ huấn luyện ({@code READY_FOR_TRAIN}). */
    @Transactional(readOnly = true)
    public Map<String, Object> getTrainingSamplesSummary() {
        List<TrainingSampleEntity> ready = trainingSampleRepository.findByStatusOrderByCreatedAtAsc("READY_FOR_TRAIN");
        Map<String, Integer> byLabel = new LinkedHashMap<>();
        for (String lbl : ALLOWED_LABELS) {
            byLabel.put(lbl, 0);
        }
        Map<String, Integer> bySource = new LinkedHashMap<>();
        for (String src : ALLOWED_SOURCES) {
            bySource.put(src, 0);
        }
        for (TrainingSampleEntity s : ready) {
            byLabel.computeIfPresent(s.getGroundTruthLabel(), (_k, v) -> v + 1);
            bySource.computeIfPresent(s.getSampleSource(), (_k, v) -> v + 1);
        }
        return Map.of(
                "readyCount", ready.size(),
                "minRequired", MIN_RETRAIN_SAMPLES,
                "byLabel", byLabel,
                "bySource", bySource
        );
    }

    /** Cho phép SuperAdmin tải trực tiếp 1 hoặc nhiều ảnh kèm nhãn chuẩn vào hàng chờ huấn luyện AI. */
    @Transactional
    public Map<String, Object> uploadManualSamples(
            UUID actorId,
            Role actorRole,
            List<MultipartFile> files,
            String groundTruthLabel,
            BigDecimal sampleWeight
    ) {
        if (groundTruthLabel == null || !ALLOWED_LABELS.contains(groundTruthLabel)) {
            throw new ApiException(ErrorCode.COMMON_BAD_REQUEST, "Nhãn huấn luyện không hợp lệ: " + groundTruthLabel);
        }
        if (files == null || files.isEmpty()) {
            throw new ApiException(ErrorCode.COMMON_BAD_REQUEST, "Vui lòng chọn ít nhất một tệp ảnh.");
        }
        BigDecimal weight = sampleWeight != null ? sampleWeight : new BigDecimal("1.50");
        int uploaded = 0;

        for (MultipartFile file : files) {
            if (file == null || file.isEmpty()) {
                continue;
            }
            if (file.getSize() > MAX_SAMPLE_FILE_BYTES) {
                throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Mỗi ảnh huấn luyện tối đa 10 MB.");
            }
            String contentType = file.getContentType() != null ? file.getContentType().toLowerCase(Locale.ROOT) : "";
            String ext = switch (contentType) {
                case "image/jpeg", "image/jpg" -> "jpg";
                case "image/png" -> "png";
                case "image/webp" -> "webp";
                default -> throw new ApiException(ErrorCode.MEDIA_INVALID_TYPE, "Chỉ chấp nhận ảnh JPEG, PNG hoặc WEBP.");
            };
            String objectName = "manual/" + UUID.randomUUID() + "." + ext;
            try (InputStream in = file.getInputStream()) {
                minioClient.putObject(
                        PutObjectArgs.builder()
                                .bucket(activeLearningBucket)
                                .object(objectName)
                                .stream(in, file.getSize(), -1)
                                .contentType(contentType.equals("image/jpg") ? "image/jpeg" : contentType)
                                .build()
                );
            } catch (Exception ex) {
                throw new ApiException(ErrorCode.EXT_STORAGE_UNAVAILABLE, "Không thể lưu ảnh mẫu lên MinIO.");
            }

            TrainingSampleEntity sample = TrainingSampleEntity.builder()
                    .ticketId(null)
                    .mongoMessageId("admin-upload-" + UUID.randomUUID())
                    .mediaObjectKey(activeLearningBucket + "/" + objectName)
                    .groundTruthLabel(groundTruthLabel)
                    .sampleSource("ADMIN_UPLOAD")
                    .sampleWeight(weight)
                    .status("READY_FOR_TRAIN")
                    .build();
            trainingSampleRepository.save(sample);
            uploaded++;
        }

        if (uploaded == 0) {
            throw new ApiException(ErrorCode.COMMON_BAD_REQUEST, "Không có ảnh hợp lệ nào được tải lên.");
        }

        auditLogService.record(
                actorId,
                actorRole,
                "UPLOAD_TRAINING_SAMPLES",
                groundTruthLabel,
                Map.of("uploadedCount", uploaded, "groundTruthLabel", groundTruthLabel, "sampleWeight", weight)
        );
        Map<String, Object> response = new LinkedHashMap<>(getTrainingSamplesSummary());
        response.put("uploadedCount", uploaded);
        return response;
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
        if (ready.size() < MIN_RETRAIN_SAMPLES) {
            throw new ApiException(
                    ErrorCode.COMMON_BAD_REQUEST,
                    "Cần tối thiểu " + MIN_RETRAIN_SAMPLES + " mẫu sẵn sàng để huấn luyện lại (hiện có " + ready.size() + ")."
            );
        }
        String targetTag = (requestedTag != null && !requestedTag.isBlank())
                ? requestedTag
                : "v1." + (modelVersionRepository.count()) + ".0";
        Double baselineF1 = modelVersionRepository.findByIsActiveTrue()
                .map(ModelVersionEntity::getMacroF1Score)
                .map(BigDecimal::doubleValue)
                .orElse(null);

        List<Map<String, Object>> samplePayloads = ready.stream()
                .map(s -> Map.<String, Object>of(
                        "sampleId", s.getId().toString(),
                        "objectKey", s.getMediaObjectKey(),
                        "groundTruthLabel", s.getGroundTruthLabel(),
                        "sampleWeight", s.getSampleWeight()
                ))
                .toList();

        Map<String, Object> reqBody = new LinkedHashMap<>();
        reqBody.put("targetVersionTag", targetTag);
        reqBody.put("samples", samplePayloads);
        if (baselineF1 != null) {
            reqBody.put("baselineF1", baselineF1);
        }

        // [Bước 2] [SECURITY] Gọi sang ai-service bằng X-Internal-Api-Key để train head + kiểm tra quality gate
        Map<String, Object> aiResp = restClient.post()
                .uri("/internal/v1/retrain")
                .header("X-Internal-Api-Key", internalApiKey)
                .body(reqBody)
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
                .orElseThrow(() -> new ApiException(ErrorCode.ADMIN_MODEL_NOT_FOUND));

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
