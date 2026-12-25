package com.aegischat.common.mapper;

import com.aegischat.common.dto.AdminDtos.AiGlobalConfigDto;
import com.aegischat.common.dto.AdminDtos.AuditLogDto;
import com.aegischat.common.dto.AdminDtos.ModelVersionDto;
import com.aegischat.common.dto.AdminDtos.ModerationTicketDto;
import com.aegischat.common.entity.AiGlobalConfigEntity;
import com.aegischat.common.entity.AuditLogEntity;
import com.aegischat.common.entity.ModelVersionEntity;
import com.aegischat.common.entity.ModerationTicketEntity;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/**
 * MapStruct mapper thuần cho các thực thể quản trị (Admin & Super Admin).
 */
@Mapper(componentModel = "spring")
public interface AdminMapper {

    @Mapping(source = "claimedBy", target = "assignedAdminId")
    @Mapping(source = "humanVerifiedLabel", target = "humanGroundTruthLabel")
    ModerationTicketDto toTicketDto(ModerationTicketEntity entity);

    @Mapping(source = "active", target = "isActive")
    ModelVersionDto toModelVersionDto(ModelVersionEntity entity);

    AiGlobalConfigDto toAiGlobalConfigDto(AiGlobalConfigEntity entity);

    @Mapping(source = "targetId", target = "targetResource")
    @Mapping(source = "detailPayload", target = "detailsPayload")
    AuditLogDto toAuditLogDto(AuditLogEntity entity);
}
