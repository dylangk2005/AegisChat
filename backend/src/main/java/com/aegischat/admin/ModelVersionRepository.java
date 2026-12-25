package com.aegischat.admin;

import com.aegischat.common.entity.ModelVersionEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ModelVersionRepository extends JpaRepository<ModelVersionEntity, UUID> {

    Optional<ModelVersionEntity> findByIsActiveTrue();

    List<ModelVersionEntity> findAllByOrderByCreatedAtDesc();
}
