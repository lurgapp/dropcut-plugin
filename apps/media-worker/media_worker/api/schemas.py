from __future__ import annotations

from typing import Optional

from lurgcut_schema import MediaAsset, TimelineProject
from pydantic import BaseModel, Field


class AnalyzeAssetRequest(BaseModel):
    path: str = Field(min_length=1)
    asset_id: Optional[str] = None
    force_refresh: bool = False


class AnalyzeAssetResponse(BaseModel):
    asset: MediaAsset
    cache_hit: bool


class InspectFolderRequest(BaseModel):
    folder_path: str = Field(min_length=1)


class InspectFolderResponse(BaseModel):
    assets: list[MediaAsset]


class MatchCutsRequest(BaseModel):
    assets: list[MediaAsset]
    min_score: float = Field(default=0.65, ge=0.0, le=1.0)
    source_asset_id: Optional[str] = None
    limit: int = Field(default=10, ge=1, le=100)


class AlignmentPayload(BaseModel):
    scale: float
    x: float
    y: float


class MatchCutCandidatePayload(BaseModel):
    source_asset_id: str
    source_keyframe_id: str
    source_time_ms: float
    target_asset_id: str
    target_keyframe_id: str
    target_time_ms: float
    score: float
    breakdown: dict[str, float]
    alignment: AlignmentPayload
    reason: str


class MatchCutsResponse(BaseModel):
    candidates: list[MatchCutCandidatePayload]


class RenderRequest(BaseModel):
    project: TimelineProject
    output_path: str = Field(min_length=1)
    preset_id: str = "youtube_1080p"


class RenderResponse(BaseModel):
    output_path: str
    preset_id: str
    duration_ms: float
    video_clip_count: int
    audio_clip_count: int
    subtitle_file: Optional[str] = None


class PresetPayload(BaseModel):
    id: str
    name: str
    width: int
    height: int
    fps: float
    video_codec: str
