from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

ShapeDescriptor = Literal["circle", "line", "rect", "none"]
CameraShot = Literal["wide", "medium", "closeup", "detail"]
RotationDirection = Literal["cw", "ccw", "none"]
MediaAssetType = Literal["video", "audio", "image", "sfx"]


class TranscriptWord(BaseModel):
    word: str
    startMs: float = Field(ge=0)
    endMs: float = Field(ge=0)
    confidence: float = Field(ge=0, le=1)


class SilenceInterval(BaseModel):
    startMs: float = Field(ge=0)
    endMs: float = Field(ge=0)
    durationMs: float = Field(ge=0)
    peakDb: Optional[float] = None


class SubjectBBox(BaseModel):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    w: float = Field(ge=0, le=1)
    h: float = Field(ge=0, le=1)


class MotionVector(BaseModel):
    dx: float = Field(ge=-1, le=1)
    dy: float = Field(ge=-1, le=1)
    rotationDir: RotationDirection = "none"


class VisualDescriptor(BaseModel):
    shape: ShapeDescriptor = "none"
    shapeScale: Optional[float] = Field(default=None, ge=0, le=1)
    dominantColors: list[str] = Field(default_factory=list)
    subjectBBox: Optional[SubjectBBox] = None
    motionVector: Optional[MotionVector] = None
    cameraShot: CameraShot = "medium"
    energyScore: float = Field(default=0.5, ge=0, le=1)
    description: str = ""
    tags: list[str] = Field(default_factory=list)


class SceneKeyframe(BaseModel):
    id: str = Field(min_length=1)
    timeMs: float = Field(ge=0)
    thumbnailPath: Optional[str] = None
    descriptor: VisualDescriptor


class SceneSegment(BaseModel):
    id: str = Field(min_length=1)
    startMs: float = Field(ge=0)
    endMs: float = Field(ge=0)
    tags: list[str] = Field(default_factory=list)
    descriptor: VisualDescriptor


class MediaAnalysis(BaseModel):
    analyzedAt: Optional[datetime] = None
    transcript: list[TranscriptWord] = Field(default_factory=list)
    silences: list[SilenceInterval] = Field(default_factory=list)
    beatsMs: list[float] = Field(default_factory=list)
    downbeatsMs: list[float] = Field(default_factory=list)
    bpm: Optional[float] = Field(default=None, gt=0)
    scenes: list[SceneSegment] = Field(default_factory=list)
    keyframes: list[SceneKeyframe] = Field(default_factory=list)


class MediaAsset(BaseModel):
    id: str = Field(min_length=1)
    path: str = Field(min_length=1)
    proxyPath: Optional[str] = None
    type: MediaAssetType = "video"
    contentHash: Optional[str] = None
    durationMs: float = Field(ge=0)
    width: int = Field(default=0, ge=0)
    height: int = Field(default=0, ge=0)
    fps: float = Field(default=0, ge=0)
    hasAudio: bool = False
    creationTime: Optional[datetime] = None
    creationTimeOverride: Optional[datetime] = None
    colorTag: Optional[str] = None
    waveformPeaks: list[float] = Field(default_factory=list)
    thumbnailStrip: list[str] = Field(default_factory=list)
    analysis: MediaAnalysis = Field(default_factory=MediaAnalysis)
