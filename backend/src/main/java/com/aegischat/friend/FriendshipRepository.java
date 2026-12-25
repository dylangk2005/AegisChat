package com.aegischat.friend;

import com.aegischat.common.entity.FriendshipEntity;
import com.aegischat.common.enums.FriendshipStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FriendshipRepository extends JpaRepository<FriendshipEntity, UUID> {

    @Query("""
            SELECT f FROM FriendshipEntity f
            WHERE (f.requesterId = :a AND f.addresseeId = :b)
               OR (f.requesterId = :b AND f.addresseeId = :a)
            """)
    Optional<FriendshipEntity> findBetween(@Param("a") UUID userA, @Param("b") UUID userB);

    @Query("""
            SELECT f FROM FriendshipEntity f
            WHERE (f.requesterId = :uid OR f.addresseeId = :uid)
              AND f.status = :status
            """)
    List<FriendshipEntity> findAllForUserWithStatus(@Param("uid") UUID userId, @Param("status") FriendshipStatus status);

    List<FriendshipEntity> findByAddresseeIdAndStatus(UUID addresseeId, FriendshipStatus status);

    List<FriendshipEntity> findByRequesterIdAndStatus(UUID requesterId, FriendshipStatus status);
}
