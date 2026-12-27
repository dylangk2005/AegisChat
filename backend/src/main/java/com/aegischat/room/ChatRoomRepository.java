package com.aegischat.room;

import com.aegischat.common.entity.ChatRoomEntity;
import com.aegischat.common.enums.RoomType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatRoomRepository extends JpaRepository<ChatRoomEntity, UUID> {

    @Query("""
            SELECT r FROM ChatRoomEntity r
            JOIN RoomMemberEntity m1 ON m1.roomId = r.id AND m1.userId = :u1
            JOIN RoomMemberEntity m2 ON m2.roomId = r.id AND m2.userId = :u2
            WHERE r.roomType = :roomType
            """)
    Optional<ChatRoomEntity> findDirectRoomBetween(
            @Param("u1") UUID user1,
            @Param("u2") UUID user2,
            @Param("roomType") RoomType roomType
    );

    @Query("""
            SELECT r FROM ChatRoomEntity r
            JOIN RoomMemberEntity m1 ON m1.roomId = r.id AND m1.userId = :u1
            JOIN RoomMemberEntity m2 ON m2.roomId = r.id AND m2.userId = :u2
            WHERE r.roomType = com.aegischat.common.enums.RoomType.GROUP
            ORDER BY r.createdAt DESC
            """)
    List<ChatRoomEntity> findMutualGroupRooms(
            @Param("u1") UUID user1,
            @Param("u2") UUID user2
    );
}
