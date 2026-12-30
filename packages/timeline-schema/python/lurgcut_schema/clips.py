from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator

from .meta import StyleId

Easing = Literal["linear", "easeInOut", "spring", "bezier"]
KeyframeProperty = Literal["x", "y", "scale", "rotation", "opacity", "volumeDb", "speed"]
TransitionType = Literal["cut", "crossfade", "zoom", "whip", "match_cut_align"]
TransitionDirection = Literal["left", "right", "up", "down", "in", "out"]
TextAnimation = Literal["none", "pop", "fade", "slide_up", "typewriter"]
TextPosition = Literal["top", "center", "bottom"]


class TransformState(BaseModel):
    x: float = 0
    y: float = 0
    scale: float = Field(default=1, gt=0)
    rotation: float = 0
    opacity: float = Field(default=1, ge=0, le=1)
    anchorX: float = Field(default=0.5, ge=0, le=1)
    anchorY: float = Field(default=0.5, ge=0, le=1)


class ClipKeyframe(BaseModel):
    id: str = Field(min_length=1)
    timeMs: float = Field(ge=0)
    property: KeyframeProperty
    value: float
    easing: Easing = "easeInOut"
    bezier: Optional[tuple[float, float, float, float]] = None


class SpeedRampPoint(BaseModel):
    timeMs: float = Field(ge=0)
    speed: float = Field(gt=0, le=16)
    easing: Easing = "easeInOut"


class TransitionSpec(BaseModel):
    type: TransitionType = "cut"
    durationMs: float = Field(default=0, ge=0)
    direction: Optional[TransitionDirection] = None


class ClipAudio(BaseModel):
    gainDb: float = Field(default=0, ge=-96, le=24)
    fadeInMs: float = Field(default=0, ge=0)
    fadeOutMs: float = Field(default=0, ge=0)
    duckingTargetDb: Optional[float] = Field(default=None, ge=-60, le=0)
    duckingTriggerTrackIds: list[str] = Field(default_factory=list)


class ClipColor(BaseModel):
    exposure: float = Field(default=0, ge=-4, le=4)
    contrast: float = Field(default=0, ge=-1, le=1)
    saturation: float = Field(default=0, ge=-1, le=1)
    temperature: float = Field(default=0, ge=-1, le=1)


class TextHighlightWord(BaseModel):
    word: str
    startOffsetMs: Optional[float] = Field(default=None, ge=0)
    endOffsetMs: Optional[float] = Field(default=None, ge=0)
    color: Optional[str] = None


class ClipTextData(BaseModel):
    text: str
    stylePreset: str = "clean_lower_third"
    highlightWords: list[TextHighlightWord] = Field(default_factory=list)
    animation: TextAnimation = "none"
    position: TextPosition = "bottom"
    subtitleMeta: Optional[str] = None


class ClipAiMeta(BaseModel):
    styleSource: Optional[StyleId] = None
    reason: str = Field(min_length=1)
    confidence: float = Field(default=0.8, ge=0, le=1)
    matchCutPairId: Optional[str] = None
    createdBy: Literal["user", "ai"] = "ai"
    createdAt: Optional[datetime] = None


class Clip(BaseModel):
    id: str = Field(min_length=1)
    trackId: str = Field(min_length=1)
    assetId: Optional[str] = None
    label: Optional[str] = None
    startMs: float = Field(ge=0)
    durationMs: float = Field(gt=0)
    sourceInMs: float = Field(default=0, ge=0)
    sourceOutMs: float = Field(default=0, ge=0)
    linkedClipId: Optional[str] = None
    speed: float = Field(default=1, gt=0, le=16)
    speedRamp: list[SpeedRampPoint] = Field(default_factory=list)
    transform: TransformState = Field(default_factory=TransformState)
    keyframes: list[ClipKeyframe] = Field(default_factory=list)
    transitionIn: TransitionSpec = Field(default_factory=TransitionSpec)
    transitionOut: TransitionSpec = Field(default_factory=TransitionSpec)
    audio: ClipAudio = Field(default_factory=ClipAudio)
    color: Optional[ClipColor] = None
    textData: Optional[ClipTextData] = None
    lockedByUser: bool = False
    aiMeta: Optional[ClipAiMeta] = None

    @model_validator(mode="after")
    def validate_source_bounds(self) -> "Clip":
        if self.sourceOutMs < self.sourceInMs:
            raise ValueError("sourceOutMs must be >= sourceInMs")
        return self
