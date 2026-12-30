from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

SCHEMA_VERSION = "1.0.0"

AspectRatio = Literal["16:9", "9:16", "4:5", "1:1"]
StyleId = Literal["dynamic", "travel", "creator"]
CreatorIntensity = Literal["calm", "balanced", "high_retention"]

ASPECT_RATIO_DIMENSIONS: dict[AspectRatio, tuple[int, int]] = {
    "16:9": (1920, 1080),
    "9:16": (1080, 1920),
    "4:5": (1080, 1350),
    "1:1": (1080, 1080),
}


class ProjectMeta(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    aspectRatio: AspectRatio = "16:9"
    width: int = Field(default=1920, gt=0)
    height: int = Field(default=1080, gt=0)
    fps: float = Field(default=30, gt=0, le=240)
    sampleRate: int = Field(default=48000, gt=0)
    activeStyle: StyleId = "dynamic"
    styleIntensity: Optional[CreatorIntensity] = None
    createdAt: datetime
    updatedAt: datetime
