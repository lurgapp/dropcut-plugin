from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from .assets import MediaAsset
from .clips import Clip
from .markers import Checkpoint, LockedRange, Marker
from .meta import ProjectMeta, SCHEMA_VERSION
from .ops import OpRecord, ProposalBatch
from .tracks import Track


class TimelineProject(BaseModel):
    schemaVersion: Literal["1.0.0"] = SCHEMA_VERSION
    projectMeta: ProjectMeta
    mediaAssets: list[MediaAsset] = Field(default_factory=list)
    tracks: list[Track] = Field(default_factory=list)
    clips: list[Clip] = Field(default_factory=list)
    markers: list[Marker] = Field(default_factory=list)
    lockedRanges: list[LockedRange] = Field(default_factory=list)
    checkpoints: list[Checkpoint] = Field(default_factory=list)
    pendingProposals: list[ProposalBatch] = Field(default_factory=list)
    opHistory: list[OpRecord] = Field(default_factory=list)
    historyCursor: int = Field(default=-1, ge=-1)
