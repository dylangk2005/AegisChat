package com.aegischat.common.dto;

import java.util.List;
import java.util.Map;

/**
 * Inbound ModerationResult payload consumed from ``moderation.result.queue`` (L1-03).
 */
public record ModerationResultDto(
        String messageId,
        String mediaType,
        String sha256,
        boolean cacheHit,
        String action,
        String predictedClass,
        String dominantViolationClass,
        Map<String, Double> probs,
        double violationScore,
        double dynamicThetaBlur,
        double dynamicThetaBlock,
        double entropy,
        double margin,
        boolean isUncertain,
        String gradcamKey,
        String targetLayer,
        List<Integer> bbox,
        Map<String, Object> videoAnalysis,
        String modelVersion,
        double latencyMs
) {}
