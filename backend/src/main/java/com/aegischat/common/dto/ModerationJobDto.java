package com.aegischat.common.dto;

import java.util.Map;

/**
 * RabbitMQ ModerationJob payload matching L1-03 and ai-service schemas.py.
 */
public record ModerationJobDto(
        String messageId,
        String roomId,
        String senderId,
        String mediaType,
        String rawObjectKey,
        int senderTrustScore,
        String activeModelVersion,
        GlobalConfigDto globalConfig
) {
    public record GlobalConfigDto(
            double baseThetaBlur,
            double baseThetaBlock,
            double uncertaintyEntropyTau,
            double uncertaintyMarginTau,
            Map<String, Double> classSeverityWeights
    ) {}
}
