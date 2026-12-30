from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator

from .meta import StyleId

MarkerKind = Literal[
    "chapter",
    "hook",
    "beat",
    "downbeat",
    "match_cut",
    "ai_note",
    "user_note",
    "j_cut",
    "l_cut",
]


class Marker(BaseModel):
    id: str = Field(min_length=1)
    timeMs: float = Field(ge=0)
    durationMs: Optional[float] = Field(default=None, ge=0)
    kind: MarkerKind = "user_note"
    label: str = Field(min_length=1)
    reason: Optional[str] = None
    color: Optional[str] = None
    createdBy: Literal["user", "ai"] = "user"
    styleSource: Optional[StyleId] = None
    targetClipId: Optional[str] = None


class LockedRange(BaseModel):
    id: str = Field(min_length=1)
    startMs: float = Field(ge=0)
    endMs: float = Field(gt=0)
    trackIds: list[str] = Field(default_factory=list)
    label: Optional[str] = None
    lockedByUser: bool = True

    @model_validator(mode="after")
    def validate_range(self) -> "LockedRange":
        if self.endMs <= self.startMs:
            raise ValueError("lockedRange.endMs must be > startMs")
        return self


class Checkpoint(BaseModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    createdAt: datetime
    createdBy: Literal["user", "ai"] = "user"
    opIndex: int = Field(ge=-1)
    snapshotJson: str = Field(min_length=2)
