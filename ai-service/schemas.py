"""Khế ước Pydantic v2 chuẩn cho AegisChat AI Service (đồng bộ 1-1 với backend Java và spec L1-03)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

ModerationClass = Literal["Safe", "Blood_Gore", "Weapon_Threat", "Fighting_Assault"]
ViolationClass = Literal["Blood_Gore", "Weapon_Threat", "Fighting_Assault"]
ModerationAction = Literal["SAFE", "BLURRED", "BLOCKED", "PREMOD_HOLD"]
MediaType = Literal["IMAGE", "VIDEO"]


class ClassSeverityWeights(BaseModel):
    """Per-violation severity multipliers used in S_viol calculation."""

    Blood_Gore: float = 1.15
    Weapon_Threat: float = 1.10
    Fighting_Assault: float = 1.00


class GlobalConfigPayload(BaseModel):
    """Server-side moderation thresholds supplied inside ModerationJob."""

    baseThetaBlur: float = 0.45
    baseThetaBlock: float = 0.80
    uncertaintyEntropyTau: float = 0.75
    uncertaintyMarginTau: float = 0.15
    classSeverityWeights: ClassSeverityWeights = Field(default_factory=ClassSeverityWeights)


class ModerationJob(BaseModel):
    """Inbound job consumed from ``moderation.image.queue`` or ``moderation.video.queue``."""

    messageId: str
    roomId: str
    senderId: str
    mediaType: MediaType
    rawObjectKey: str
    senderTrustScore: int = Field(ge=0, le=100, default=100)
    activeModelVersion: str = "v1.0.0"
    globalConfig: GlobalConfigPayload = Field(default_factory=GlobalConfigPayload)


class ClassProbabilities(BaseModel):
    """4-class softmax probability vector summing to 1.0."""

    Safe: float
    Blood_Gore: float
    Weapon_Threat: float
    Fighting_Assault: float


class ViolatedSegment(BaseModel):
    """Detected violent time segment inside a video."""

    start_sec: float
    end_sec: float
    max_score: float
    predicted_class: ViolationClass | ModerationClass
    evidence_frame_key: str | None = None
    gradcam_key: str | None = None


class VideoAnalysis(BaseModel):
    """Detailed 2-phase video moderation telemetry."""

    total_extracted_frames: int
    unique_frames_after_filter: int
    dedup_saved_ratio: float
    zoomed_regions_count: int = 0
    early_stopped: bool = False
    peak_timestamp_sec: float | None = None
    violated_segments: list[ViolatedSegment] = Field(default_factory=list)


class ModerationResult(BaseModel):
    """Outbound moderation decision published to ``moderation.result.queue``."""

    messageId: str
    mediaType: MediaType
    sha256: str
    cacheHit: bool
    action: ModerationAction
    predictedClass: ModerationClass
    dominantViolationClass: ViolationClass | None = None
    probs: ClassProbabilities
    violationScore: float
    dynamicThetaBlur: float
    dynamicThetaBlock: float
    entropy: float
    margin: float
    isUncertain: bool
    gradcamKey: str | None = None
    targetLayer: str = "features.16.0"
    bbox: list[int] | None = None
    videoAnalysis: VideoAnalysis | None = None
    modelVersion: str
    latencyMs: float


class RetrainSampleInput(BaseModel):
    """Curated training sample passed from Spring Boot to ``/internal/v1/retrain``."""

    sampleId: str
    objectKey: str
    groundTruthLabel: ModerationClass
    sampleWeight: float = 1.0


class RetrainRequest(BaseModel):
    """Request payload for Live Head-Retrain."""

    targetVersionTag: str
    samples: list[RetrainSampleInput]
    baselineF1: float | None = None


class RetrainMetrics(BaseModel):
    """Evaluation Gate metrics returned by Live Head-Retrain."""

    coreSampleCount: int
    newSampleCount: int
    macroF1Score: float
    minViolationRecall: float
    falsePositiveRate: float
    avgLatencyMs: float
    confusionMatrix: dict[str, object]


class RetrainResponse(BaseModel):
    """Response payload for ``POST /internal/v1/retrain``."""

    status: Literal["DEPLOYED", "REJECTED_KEEP_CURRENT"]
    versionTag: str
    onnxObjectKey: str | None = None
    pthObjectKey: str | None = None
    coreSampleCount: int
    newSampleCount: int
    macroF1Score: float
    minViolationRecall: float
    falsePositiveRate: float
    avgLatencyMs: float
    confusionMatrix: dict[str, object]
    warning: str | None = None


class ReloadRequest(BaseModel):
    """Request payload for ``POST /internal/v1/reload`` (Hot-Reload / Rollback)."""

    versionTag: str
    onnxObjectKey: str
    pthObjectKey: str | None = None


class ReloadResponse(BaseModel):
    """Response payload confirming active ONNX + PyTorch model version."""

    status: Literal["RELOADED"]
    versionTag: str
    onnxObjectKey: str
    pthObjectKey: str | None = None
    mode: Literal["mock", "onnx"]


class HealthResponse(BaseModel):
    """Service health check payload for ``GET /health``."""

    status: Literal["ok", "degraded"]
    mode: Literal["mock", "onnx"]
    modelVersion: str
    pthVersion: str | None = None
    rabbitmq: str
    redis: str
    minio: str


class SyncImageModerationResponse(BaseModel):
    """Synchronous moderation decision returned by ``POST /internal/v1/moderate/image`` (e.g., avatars)."""

    action: ModerationAction
    predictedClass: ModerationClass
    dominantViolationClass: ViolationClass | None = None
    violationScore: float
    probs: ClassProbabilities
    modelVersion: str
    latencyMs: float
