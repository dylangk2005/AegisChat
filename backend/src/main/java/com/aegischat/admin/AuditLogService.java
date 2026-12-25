package com.aegischat.admin;

import com.aegischat.common.entity.AuditLogEntity;
import com.aegischat.common.enums.Role;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Dịch vụ ghi nhận nhật ký kiểm toán ({@code audit_logs}) cho mọi hành động Admin và Super Admin.
 */
@RequiredArgsConstructor
@Service
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;

    /** Ghi một bản ghi audit log vào PostgreSQL. */
    public void record(UUID actorId, Role actorRole, String actionType, String targetId, Map<String, Object> detail) {
        AuditLogEntity logEntry = AuditLogEntity.builder()
                .actorId(actorId)
                .actorRole(actorRole.name())
                .actionType(actionType)
                .targetId(targetId)
                .detailPayload(detail)
                .build();
        auditLogRepository.save(logEntry);
    }
}
