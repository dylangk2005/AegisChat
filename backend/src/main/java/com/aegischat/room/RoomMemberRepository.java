package com.aegischat.room;

import com.aegischat.common.entity.RoomMemberEntity;
import com.aegischat.common.enums.FolderStatus;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoomMemberRepository extends JpaRepository<RoomMemberEntity, UUID> {

    List<RoomMemberEntity> findByRoomId(UUID roomId);

    List<RoomMemberEntity> findByRoomIdIn(Collection<UUID> roomIds);

    Optional<RoomMemberEntity> findByRoomIdAndUserId(UUID roomId, UUID userId);

    List<RoomMemberEntity> findByUserId(UUID userId);

    List<RoomMemberEntity> findByUserIdAndFolderStatus(UUID userId, FolderStatus folderStatus);
}
