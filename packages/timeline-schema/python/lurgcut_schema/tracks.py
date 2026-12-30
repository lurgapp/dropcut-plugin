from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

TrackType = Literal["video", "overlay", "text", "dialogue", "ambient", "sfx", "music"]


class Track(BaseModel):
    id: str = Field(min_length=1)
    type: TrackType
    name: str = Field(min_length=1)
    order: int = Field(default=0, ge=0)
    muted: bool = False
    solo: bool = False
    hidden: bool = False
    lockedByUser: bool = False
    volumeDb: float = Field(default=0, ge=-96, le=24)


def create_default_tracks() -> list[Track]:
    return [
        Track(id="V2", type="overlay", name="B-roll / Overlays", order=0),
        Track(id="V1", type="video", name="Main Video", order=1),
        Track(id="T1", type="text", name="Captions / Titles", order=2),
        Track(id="A1", type="dialogue", name="Dialogue / Speech", order=3),
        Track(id="A2", type="ambient", name="Ambient / Location", order=4, volumeDb=-6),
        Track(id="A3", type="sfx", name="SFX", order=5, volumeDb=-3),
        Track(id="A4", type="music", name="Music", order=6, volumeDb=-10),
    ]
