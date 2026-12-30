from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException, Request

from ..analysis import analyze_media_asset, find_match_cuts, inspect_media_folder
from ..config import WorkerConfig
from ..render import EXPORT_PRESETS, export_project
from .schemas import (
    AlignmentPayload,
    AnalyzeAssetRequest,
    AnalyzeAssetResponse,
    InspectFolderRequest,
    InspectFolderResponse,
    MatchCutCandidatePayload,
    MatchCutsRequest,
    MatchCutsResponse,
    PresetPayload,
    RenderRequest,
    RenderResponse,
)

router = APIRouter()


def _get_config(request: Request) -> WorkerConfig:
    return request.app.state.worker_config


@router.get("/health")
def health(request: Request) -> dict[str, str]:
    cfg = _get_config(request)
    return {
        "status": "ok",
        "transcript_backend": cfg.transcript_backend,
        "vlm_backend": cfg.vlm_backend,
        "cache_dir": str(cfg.cache_dir),
    }


@router.get("/presets", response_model=list[PresetPayload])
def list_presets() -> list[PresetPayload]:
    return [
        PresetPayload(
            id=p.id,
            name=p.name,
            width=p.width,
            height=p.height,
            fps=p.fps,
            video_codec=p.video_codec,
        )
        for p in EXPORT_PRESETS.values()
    ]


@router.post("/analyze", response_model=AnalyzeAssetResponse)
def analyze_endpoint(body: AnalyzeAssetRequest, request: Request) -> AnalyzeAssetResponse:
    cfg = _get_config(request)
    try:
        asset, cache_hit = analyze_media_asset(
            Path(body.path),
            cfg,
            asset_id=body.asset_id,
            force_refresh=body.force_refresh,
        )
        return AnalyzeAssetResponse(asset=asset, cache_hit=cache_hit)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/inspect-folder", response_model=InspectFolderResponse)
def inspect_folder_endpoint(body: InspectFolderRequest, request: Request) -> InspectFolderResponse:
    cfg = _get_config(request)
    try:
        assets = inspect_media_folder(Path(body.folder_path), cfg)
        return InspectFolderResponse(assets=assets)
    except NotADirectoryError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/match-cuts", response_model=MatchCutsResponse)
def match_cuts_endpoint(body: MatchCutsRequest) -> MatchCutsResponse:
    candidates = find_match_cuts(
        assets=body.assets,
        min_score=body.min_score,
        source_asset_id=body.source_asset_id,
        limit=body.limit,
    )
    return MatchCutsResponse(
        candidates=[
            MatchCutCandidatePayload(
                source_asset_id=c.source_asset_id,
                source_keyframe_id=c.source_keyframe_id,
                source_time_ms=c.source_time_ms,
                target_asset_id=c.target_asset_id,
                target_keyframe_id=c.target_keyframe_id,
                target_time_ms=c.target_time_ms,
                score=c.score,
                breakdown=c.breakdown,
                alignment=AlignmentPayload(
                    scale=c.alignment.scale,
                    x=c.alignment.x,
                    y=c.alignment.y,
                ),
                reason=c.reason,
            )
            for c in candidates
        ]
    )


@router.post("/render", response_model=RenderResponse)
def render_endpoint(body: RenderRequest, request: Request) -> RenderResponse:
    cfg = _get_config(request)
    try:
        result = export_project(
            project=body.project,
            output_path=Path(body.output_path),
            preset_id=body.preset_id,
            ffmpeg_bin=cfg.ffmpeg_bin,
        )
        return RenderResponse(
            output_path=str(result.output_path),
            preset_id=result.preset_id,
            duration_ms=result.duration_ms,
            video_clip_count=result.video_clip_count,
            audio_clip_count=result.audio_clip_count,
            subtitle_file=str(result.subtitle_file) if result.subtitle_file else None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
