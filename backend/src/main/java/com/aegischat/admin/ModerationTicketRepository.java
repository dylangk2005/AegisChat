package com.aegischat.admin;

import com.aegischat.common.entity.ModerationTicketEntity;
import com.aegischat.common.enums.TicketStatus;
import com.aegischat.common.enums.TicketType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ModerationTicketRepository extends JpaRepository<ModerationTicketEntity, UUID> {

    List<ModerationTicketEntity> findAllByOrderByCreatedAtDesc();

    List<ModerationTicketEntity> findByStatusOrderByCreatedAtDesc(TicketStatus status);

    Optional<ModerationTicketEntity> findByMongoMessageIdAndTicketType(String mongoMessageId, TicketType ticketType);
}
