package com.aegischat.auth;

import com.aegischat.common.entity.UserEntity;
import com.aegischat.common.enums.AccountType;
import java.util.List;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Daily midnight job auto-upgrading MINOR accounts that turn 18 to ADULT + PersonalShield ON.
 */
@Component
public class AgeUpgradeScheduler {

    private final UserRepository userRepository;
    private final AuthService authService;

    public AgeUpgradeScheduler(UserRepository userRepository, AuthService authService) {
        this.userRepository = userRepository;
        this.authService = authService;
    }

    @Scheduled(cron = "0 0 0 * * *")
    @Transactional
    public void upgradeEligibleMinors() {
        List<UserEntity> minors = userRepository.findByAccountTypeAndIsActiveTrue(AccountType.MINOR);
        for (UserEntity minor : minors) {
            if (authService.upgradeMinorIfEligible(minor)) {
                userRepository.save(minor);
            }
        }
    }
}
