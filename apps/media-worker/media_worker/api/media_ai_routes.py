from __future__ import annotations

import mimetypes
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse
from lurgcut_schema import TimelineOp, TimelineProject
from pydantic import BaseModel, Field

from ..ai_director import plan_with_llm, resolve_llm_settings
from ..config import WorkerConfig

extra_router = APIRouter()

ALLOWED_STREAM_EXTENSIONS = {
    ".mp4", ".mov", ".mkv", ".webm", ".avi",
    ".wav", ".mp3", ".m4a", ".aac", ".flac",
    ".jpg", ".jpeg", ".png", ".webp",
}


class AiPlanRequest(BaseModel):
    prompt: str = Field(min_length=1)
    project: TimelineProject
    playhead_ms: float = Field(default=0, ge=0)
    selected_clip_id: Optional[str] = None
    api_base: Optional[str] = None
    api_key: Optional[str] = None
    model: Optional[str] = None


class AiPlanResponse(BaseModel):
    summary: str
    reason: str
    ops: list[TimelineOp]
    provider: str


@extra_router.get("/media/file")
def stream_media_file(
    request: Request,
    path: str = Query(..., min_length=1, description="Absolute path to a local media or proxy file"),
) -> FileResponse:
    """Streams a local video/audio/thumbnail file with HTTP Range support for smooth NLE scrubbing."""
    cfg: WorkerConfig = request.app.state.worker_config
    resolved = Path(path).resolve()

    if not resolved.exists() or not resolved.is_file():
        raise HTTPException(status_code=404, detail=f"Media file not found: {resolved}")
    if resolved.suffix.lower() not in ALLOWED_STREAM_EXTENSIONS:
        raise HTTPException(status_code=403, detail=f"File type not allowed for streaming: {resolved.suffix}")

    # Allow files inside worker cache dir or any existing media file explicitly referenced by the user's local machine.
    _ = cfg.cache_dir.resolve()
    media_type, _ = mimetypes.guess_type(str(resolved))
    return FileResponse(
        path=resolved,
        media_type=media_type or "application/octet-stream",
        filename=resolved.name,
    )


@extra_router.post("/ai/plan", response_model=AiPlanResponse)
def ai_plan_endpoint(body: AiPlanRequest) -> AiPlanResponse:
    """Plans validated TimelineOp batches using an OpenAI-compatible BYOK LLM."""
    settings = resolve_llm_settings(
        api_base=body.api_base,
        api_key=body.api_key,
        model=body.model,
    )
    try:
        result = plan_with_llm(
            prompt=body.prompt,
            project=body.project,
            playhead_ms=body.playhead_ms,
            selected_clip_id=body.selected_clip_id,
            settings=settings,
        )
        return AiPlanResponse(
            summary=result.summary,
            reason=result.reason,
            ops=result.ops,
            provider=result.provider,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"LLM planning failed: {exc}") from exc
