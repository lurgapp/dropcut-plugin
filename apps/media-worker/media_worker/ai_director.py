from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Any, Optional

import httpx
from lurgcut_schema import TimelineOp, TimelineProject
from pydantic import BaseModel, Field, TypeAdapter

_OP_LIST_ADAPTER = TypeAdapter(list[TimelineOp])

SYSTEM_PROMPT = """You are Dropcut Studio AI Director.
You edit a non-destructive .lurgcut.json v1 timeline using ONLY valid TimelineOp JSON objects.
Strict rules:
1. NEVER modify, move, split, trim, delete, or unlock tracks/clips/ranges with lockedByUser=true.
2. Always provide a concise Russian `reason` explaining the edit (e.g. "match cut по круглой форме", "J-cut 0.8s").
3. Return strict JSON object: {"summary": string, "reason": string, "ops": TimelineOp[]}.
Supported op types: add_clip, remove_clip, update_clip, move_clip, trim_clip, split_clip,
ripple_delete_range, unlink_clip, link_clips, add_marker, remove_marker, update_meta.
"""


@dataclass(frozen=True)
class LlmSettings:
    api_base: str
    api_key: str
    model: str


class AiPlanResult(BaseModel):
    summary: str
    reason: str
    ops: list[TimelineOp] = Field(default_factory=list)
    provider: str = "openai_compat"


def resolve_llm_settings(
    api_base: Optional[str] = None,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
) -> LlmSettings:
    return LlmSettings(
        api_base=(api_base or os.getenv("DROPCUT_LLM_API_BASE") or os.getenv("DROPCUT_VLM_API_BASE") or "https://api.openai.com/v1").rstrip("/"),
        api_key=api_key or os.getenv("DROPCUT_LLM_API_KEY") or os.getenv("OPENAI_API_KEY") or "",
        model=model or os.getenv("DROPCUT_LLM_MODEL") or "gpt-4o-mini",
    )


def _compact_project_context(
    project: TimelineProject,
    playhead_ms: float,
    selected_clip_id: Optional[str],
) -> dict[str, Any]:
    return {
        "playheadMs": playhead_ms,
        "selectedClipId": selected_clip_id,
        "activeStyle": project.projectMeta.activeStyle,
        "styleIntensity": project.projectMeta.styleIntensity,
        "aspectRatio": project.projectMeta.aspectRatio,
        "tracks": [
            {"id": t.id, "type": t.type, "lockedByUser": t.lockedByUser}
            for t in project.tracks
        ],
        "assets": [
            {
                "id": a.id,
                "type": a.type,
                "durationMs": a.durationMs,
                "silences": [s.model_dump() for s in a.analysis.silences[:12]],
                "bpm": a.analysis.bpm,
                "beatsMs": a.analysis.beatsMs[:24],
                "shapes": list({s.descriptor.shape for s in a.analysis.scenes if s.descriptor.shape != "none"}),
                "transcriptPreview": " ".join(w.word for w in a.analysis.transcript[:25]),
            }
            for a in project.mediaAssets
        ],
        "clips": [
            {
                "id": c.id,
                "trackId": c.trackId,
                "assetId": c.assetId,
                "label": c.label,
                "startMs": c.startMs,
                "durationMs": c.durationMs,
                "sourceInMs": c.sourceInMs,
                "sourceOutMs": c.sourceOutMs,
                "speed": c.speed,
                "linkedClipId": c.linkedClipId,
                "lockedByUser": c.lockedByUser,
            }
            for c in project.clips[:60]
        ],
        "lockedRanges": [r.model_dump() for r in project.lockedRanges],
        "markers": [
            {"id": m.id, "timeMs": m.timeMs, "kind": m.kind, "label": m.label}
            for m in project.markers[:30]
        ],
    }


def plan_with_llm(
    prompt: str,
    project: TimelineProject,
    playhead_ms: float,
    selected_clip_id: Optional[str],
    settings: LlmSettings,
) -> AiPlanResult:
    """Calls an OpenAI-compatible LLM (BYOK) and strictly validates returned TimelineOps."""
    if not settings.api_key:
        raise ValueError(
            "LLM API key is missing. Pass api_key in the request or set DROPCUT_LLM_API_KEY / OPENAI_API_KEY."
        )

    context_payload = _compact_project_context(project, playhead_ms, selected_clip_id)
    user_content = (
        f"User request: {prompt}\n\n"
        f"Timeline context JSON:\n{json.dumps(context_payload, ensure_ascii=False)}"
    )

    resp = httpx.post(
        f"{settings.api_base}/chat/completions",
        headers={"Authorization": f"Bearer {settings.api_key}"},
        json={
            "model": settings.model,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_content},
            ],
            "temperature": 0.2,
        },
        timeout=60.0,
    )
    resp.raise_for_status()
    raw_content = resp.json()["choices"][0]["message"]["content"]
    parsed = json.loads(raw_content)
    ops = _OP_LIST_ADAPTER.validate_python(parsed.get("ops", []))
    return AiPlanResult(
        summary=str(parsed.get("summary") or "План сгенерирован AI Director"),
        reason=str(parsed.get("reason") or prompt[:60]),
        ops=ops,
        provider=f"{settings.model}",
    )
