from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal, Optional, Union

from pydantic import BaseModel, Field

from .assets import MediaAsset
from .clips import (
    Clip,
    ClipAiMeta,
    ClipAudio,
    ClipColor,
    ClipKeyframe,
    ClipTextData,
    SpeedRampPoint,
    TransformState,
    TransitionSpec,
)
from .markers import LockedRange, Marker
from .meta import AspectRatio, CreatorIntensity, StyleId
from .tracks import Track, TrackType

OpActor = Literal["user", "ai"]
OpMode = Literal["direct", "propose"]
ProposalStatus = Literal["pending", "accepted", "rejected"]


class ClipPatch(BaseModel):
    trackId: Optional[str] = None
    label: Optional[str] = None
    startMs: Optional[float] = Field(default=None, ge=0)
    durationMs: Optional[float] = Field(default=None, gt=0)
    sourceInMs: Optional[float] = Field(default=None, ge=0)
    sourceOutMs: Optional[float] = Field(default=None, ge=0)
    linkedClipId: Optional[str] = None
    speed: Optional[float] = Field(default=None, gt=0, le=16)
    speedRamp: Optional[list[SpeedRampPoint]] = None
    transform: Optional[TransformState] = None
    keyframes: Optional[list[ClipKeyframe]] = None
    transitionIn: Optional[TransitionSpec] = None
    transitionOut: Optional[TransitionSpec] = None
    audio: Optional[ClipAudio] = None
    color: Optional[ClipColor] = None
    textData: Optional[ClipTextData] = None
    aiMeta: Optional[ClipAiMeta] = None


class TrackPatch(BaseModel):
    type: Optional[TrackType] = None
    name: Optional[str] = None
    order: Optional[int] = Field(default=None, ge=0)
    muted: Optional[bool] = None
    solo: Optional[bool] = None
    hidden: Optional[bool] = None
    lockedByUser: Optional[bool] = None
    volumeDb: Optional[float] = Field(default=None, ge=-96, le=24)


class MetaPatch(BaseModel):
    name: Optional[str] = None
    aspectRatio: Optional[AspectRatio] = None
    width: Optional[int] = Field(default=None, gt=0)
    height: Optional[int] = Field(default=None, gt=0)
    fps: Optional[float] = Field(default=None, gt=0, le=240)
    sampleRate: Optional[int] = Field(default=None, gt=0)
    activeStyle: Optional[StyleId] = None
    styleIntensity: Optional[CreatorIntensity] = None
    updatedAt: Optional[datetime] = None


class AddClipOp(BaseModel):
    type: Literal["add_clip"] = "add_clip"
    clip: Clip
    reason: Optional[str] = None


class RemoveClipOp(BaseModel):
    type: Literal["remove_clip"] = "remove_clip"
    clipId: str
    ripple: bool = False
    reason: Optional[str] = None


class UpdateClipOp(BaseModel):
    type: Literal["update_clip"] = "update_clip"
    clipId: str
    patch: ClipPatch
    reason: Optional[str] = None


class MoveClipOp(BaseModel):
    type: Literal["move_clip"] = "move_clip"
    clipId: str
    startMs: float = Field(ge=0)
    trackId: Optional[str] = None
    moveLinked: bool = True
    reason: Optional[str] = None


class TrimClipOp(BaseModel):
    type: Literal["trim_clip"] = "trim_clip"
    clipId: str
    edge: Literal["in", "out"]
    deltaMs: float
    trimLinked: bool = False
    reason: Optional[str] = None


class SplitClipOp(BaseModel):
    type: Literal["split_clip"] = "split_clip"
    clipId: str
    atMs: float = Field(ge=0)
    newClipId: str
    newLinkedClipId: Optional[str] = None
    splitLinked: bool = True
    reason: Optional[str] = None


class RippleDeleteRangeOp(BaseModel):
    type: Literal["ripple_delete_range"] = "ripple_delete_range"
    startMs: float = Field(ge=0)
    endMs: float = Field(gt=0)
    trackIds: list[str] = Field(default_factory=list)
    reason: Optional[str] = None


class UnlinkClipOp(BaseModel):
    type: Literal["unlink_clip"] = "unlink_clip"
    clipId: str
    reason: Optional[str] = None


class LinkClipsOp(BaseModel):
    type: Literal["link_clips"] = "link_clips"
    clipAId: str
    clipBId: str
    reason: Optional[str] = None


class SetClipLockOp(BaseModel):
    type: Literal["set_clip_lock"] = "set_clip_lock"
    clipId: str
    locked: bool
    reason: Optional[str] = None


class AddTrackOp(BaseModel):
    type: Literal["add_track"] = "add_track"
    track: Track
    reason: Optional[str] = None


class RemoveTrackOp(BaseModel):
    type: Literal["remove_track"] = "remove_track"
    trackId: str
    reason: Optional[str] = None


class UpdateTrackOp(BaseModel):
    type: Literal["update_track"] = "update_track"
    trackId: str
    patch: TrackPatch
    reason: Optional[str] = None


class SetTrackLockOp(BaseModel):
    type: Literal["set_track_lock"] = "set_track_lock"
    trackId: str
    locked: bool
    reason: Optional[str] = None


class AddMarkerOp(BaseModel):
    type: Literal["add_marker"] = "add_marker"
    marker: Marker
    reason: Optional[str] = None


class RemoveMarkerOp(BaseModel):
    type: Literal["remove_marker"] = "remove_marker"
    markerId: str
    reason: Optional[str] = None


class AddLockedRangeOp(BaseModel):
    type: Literal["add_locked_range"] = "add_locked_range"
    range: LockedRange
    reason: Optional[str] = None


class RemoveLockedRangeOp(BaseModel):
    type: Literal["remove_locked_range"] = "remove_locked_range"
    rangeId: str
    reason: Optional[str] = None


class AddAssetOp(BaseModel):
    type: Literal["add_asset"] = "add_asset"
    asset: MediaAsset
    reason: Optional[str] = None


class UpdateMetaOp(BaseModel):
    type: Literal["update_meta"] = "update_meta"
    patch: MetaPatch
    reason: Optional[str] = None


TimelineOp = Annotated[
    Union[
        AddClipOp,
        RemoveClipOp,
        UpdateClipOp,
        MoveClipOp,
        TrimClipOp,
        SplitClipOp,
        RippleDeleteRangeOp,
        UnlinkClipOp,
        LinkClipsOp,
        SetClipLockOp,
        AddTrackOp,
        RemoveTrackOp,
        UpdateTrackOp,
        SetTrackLockOp,
        AddMarkerOp,
        RemoveMarkerOp,
        AddLockedRangeOp,
        RemoveLockedRangeOp,
        AddAssetOp,
        UpdateMetaOp,
    ],
    Field(discriminator="type"),
]


class OpRecord(BaseModel):
    id: str = Field(min_length=1)
    timestamp: datetime
    actor: OpActor
    reason: str = Field(min_length=1)
    ops: list[TimelineOp] = Field(min_length=1)
    beforeSnapshotJson: str = Field(min_length=2)
    afterSnapshotJson: str = Field(min_length=2)


class PreviewDiff(BaseModel):
    addedClipIds: list[str] = Field(default_factory=list)
    removedClipIds: list[str] = Field(default_factory=list)
    modifiedClipIds: list[str] = Field(default_factory=list)
    addedMarkerIds: list[str] = Field(default_factory=list)


class ProposalBatch(BaseModel):
    id: str = Field(min_length=1)
    createdAt: datetime
    actor: OpActor = "ai"
    reason: str = Field(min_length=1)
    status: ProposalStatus = "pending"
    ops: list[TimelineOp] = Field(min_length=1)
    previewDiff: PreviewDiff = Field(default_factory=PreviewDiff)
