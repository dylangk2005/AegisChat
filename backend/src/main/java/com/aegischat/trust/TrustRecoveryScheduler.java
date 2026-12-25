package com.aegischat.trust;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class TrustRecoveryScheduler {

    private final TrustScoreService trustScoreService;

    public TrustRecoveryScheduler(TrustScoreService trustScoreService) {
        this.trustScoreService = trustScoreService;
    }

    @Scheduled(cron = "0 0 1 * * *")
    public void recoverCleanUsers() {
        trustScoreService.runWeeklyRecovery();
    }
}
