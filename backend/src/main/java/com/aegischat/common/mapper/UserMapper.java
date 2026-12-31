package com.aegischat.common.mapper;

import com.aegischat.common.dto.AuthDtos.RegisterRequest;
import com.aegischat.common.dto.AuthDtos.UserProfileDto;
import com.aegischat.common.dto.AuthDtos.UserSearchItemDto;
import com.aegischat.common.entity.UserEntity;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/**
 * MapStruct mapper thuần cho {@link UserEntity} <-> DTO xác thực và hồ sơ người dùng.
 * Không đặt logic nghiệp vụ hoặc lọc quyền trong mapper.
 */
@Mapper(componentModel = "spring")
public interface UserMapper {

    UserProfileDto toProfileDto(UserEntity entity);

    UserSearchItemDto toSearchItemDto(UserEntity entity);

    /**
     * Khởi tạo thực thể {@link UserEntity} từ form đăng ký; các trường bảo mật/tuổi được Service gán riêng.
     */
    @Mapping(target = "id", ignore = true)
    @Mapping(target = "username", ignore = true)
    @Mapping(target = "displayName", ignore = true)
    @Mapping(target = "email", ignore = true)
    @Mapping(target = "emailVerified", ignore = true)
    @Mapping(target = "googleSub", ignore = true)
    @Mapping(target = "passwordHash", ignore = true)
    @Mapping(target = "passwordChangedAt", ignore = true)
    @Mapping(target = "avatarObjectKey", ignore = true)
    @Mapping(target = "accountType", ignore = true)
    @Mapping(target = "role", ignore = true)
    @Mapping(target = "personalShield", ignore = true)
    @Mapping(target = "allowStrangerMessages", ignore = true)
    @Mapping(target = "trustScore", ignore = true)
    @Mapping(target = "accountStatus", ignore = true)
    @Mapping(target = "bannedUntil", ignore = true)
    @Mapping(target = "banReason", ignore = true)
    @Mapping(target = "mediaRestrictedUntil", ignore = true)
    @Mapping(target = "lastSeenAt", ignore = true)
    @Mapping(target = "isActive", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    UserEntity toNewEntity(RegisterRequest req);
}
