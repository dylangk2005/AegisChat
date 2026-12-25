package com.aegischat.admin;

import com.aegischat.common.entity.AiGlobalConfigEntity;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiGlobalConfigRepository extends JpaRepository<AiGlobalConfigEntity, UUID> {
}
