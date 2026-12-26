package com.aegischat.auth;

import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<UserEntity, UUID> {

    Optional<UserEntity> findByUsername(String username);

    Optional<UserEntity> findByEmail(String email);

    @Query("SELECT u FROM UserEntity u WHERE LOWER(u.username) = LOWER(:login) OR LOWER(u.email) = LOWER(:login)")
    Optional<UserEntity> findByUsernameOrEmail(@Param("login") String login);

    List<UserEntity> findByAccountTypeAndIsActiveTrue(AccountType accountType);

    List<UserEntity> findByIsActiveTrue();

    @Query("SELECT u FROM UserEntity u WHERE LOWER(u.username) LIKE LOWER(CONCAT('%', :kw, '%')) AND u.isActive = true")
    List<UserEntity> searchActiveByUsername(@Param("kw") String keyword);
}
