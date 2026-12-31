package com.aegischat.admin;

import com.aegischat.common.entity.TrainingSampleEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrainingSampleRepository extends JpaRepository<TrainingSampleEntity, UUID> {

    List<TrainingSampleEntity> findByStatusOrderByCreatedAtAsc(String status);

    List<TrainingSampleEntity> findByStatusOrderByCreatedAtDesc(String status);
}
