from __future__ import annotations

import base64
import hashlib
import json
from pathlib import Path
from typing import Protocol

import httpx
from lurgcut_schema import (
    CameraShot,
    MotionVector,
    RotationDirection,
    SceneKeyframe,
    ShapeDescriptor,
    SubjectBBox,
    VisualDescriptor,
)

from ..config import WorkerConfig

_SHAPES: tuple[ShapeDescriptor, ...] = ("circle", "line", "rect", "none")
_SHOTS: tuple[CameraShot, ...] = ("wide", "medium", "closeup", "detail")
_ROTATIONS: tuple[RotationDirection, ...] = ("cw", "ccw", "none")
_PALETTES: tuple[list[str], ...] = (
    ["#1E293B", "#F59E0B"],
    ["#0F172A", "#38BDF8"],
    ["#18181B", "#EF4444"],
    ["#14532D", "#A3E635"],
)


class VlmTagger(Protocol):
    def tag_keyframe(self, image_path: Path, time_ms: float) -> VisualDescriptor: ...


class MockVlmTagger:
    """Deterministic local mock tagger producing stable visual descriptors without API keys."""

    def tag_keyframe(self, image_path: Path, time_ms: float) -> VisualDescriptor:
        seed = hashlib.sha256(f"{image_path.name}:{int(time_ms)}".encode("utf-8")).digest()
        shape = _SHAPES[seed[0] % len(_SHAPES)]
        shot = _SHOTS[seed[1] % len(_SHOTS)]
        rot = _ROTATIONS[seed[2] % len(_ROTATIONS)]
        colors = _PALETTES[seed[3] % len(_PALETTES)]
        cx = 0.25 + (seed[4] / 255.0) * 0.5
        cy = 0.25 + (seed[5] / 255.0) * 0.5
        bw = 0.25 + (seed[6] / 255.0) * 0.35
        bh = 0.25 + (seed[7] / 255.0) * 0.35
        energy = round(0.25 + (seed[8] / 255.0) * 0.7, 2)
        dx = round(((seed[9] / 255.0) * 2.0 - 1.0) * 0.6, 2)
        dy = round(((seed[10] / 255.0) * 2.0 - 1.0) * 0.4, 2)

        return VisualDescriptor(
            shape=shape,
            shapeScale=round((bw + bh) / 2.0, 2),
            dominantColors=colors,
            subjectBBox=SubjectBBox(
                x=round(max(0.0, cx - bw / 2.0), 3),
                y=round(max(0.0, cy - bh / 2.0), 3),
                w=round(min(1.0, bw), 3),
                h=round(min(1.0, bh), 3),
            ),
            motionVector=MotionVector(dx=dx, dy=dy, rotationDir=rot),
            cameraShot=shot,
            energyScore=energy,
            description=f"Mock tagged {shot} shot with {shape} subject",
            tags=[shape, shot, "mock_vlm"],
        )


class OpenAICompatVlmTagger:
    """OpenAI-compatible VLM tagger (BYOK) returning structured VisualDescriptor JSON."""

    PROMPT = (
        "Analyze this video frame for Match Cut video editing. "
        "Return strict JSON with keys: shape (circle|line|rect|none), shapeScale (0..1), "
        "dominantColors (hex array), subjectBBox ({x,y,w,h} normalized 0..1), "
        "motionVector ({dx,dy,rotationDir: cw|ccw|none}), cameraShot (wide|medium|closeup|detail), "
        "energyScore (0..1), description (short string), tags (string array)."
    )

    def __init__(self, api_base: str, api_key: str, model: str) -> None:
        self.api_base = api_base.rstrip("/")
        self.api_key = api_key
        self.model = model

    def tag_keyframe(self, image_path: Path, time_ms: float) -> VisualDescriptor:
        if not self.api_key:
            raise RuntimeError("DROPCUT_VLM_API_KEY is required for openai_compat VLM backend")
        encoded = base64.b64encode(image_path.read_bytes()).decode("ascii")
        resp = httpx.post(
            f"{self.api_base}/chat/completions",
            headers={"Authorization": f"Bearer {self.api_key}"},
            json={
                "model": self.model,
                "response_format": {"type": "json_object"},
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": self.PROMPT},
                            {
                                "type": "image_url",
                                "image_url": {"url": f"data:image/jpeg;base64,{encoded}"},
                            },
                        ],
                    }
                ],
            },
            timeout=60.0,
        )
        resp.raise_for_status()
        content = resp.json()["choices"][0]["message"]["content"]
        return VisualDescriptor.model_validate(json.loads(content))


def build_vlm_tagger(config: WorkerConfig) -> VlmTagger:
    if config.vlm_backend == "openai_compat":
        return OpenAICompatVlmTagger(config.vlm_api_base, config.vlm_api_key, config.vlm_model)
    return MockVlmTagger()


def tag_thumbnails_as_keyframes(
    asset_id: str,
    thumbnail_paths: list[str],
    duration_ms: float,
    tagger: VlmTagger,
) -> list[SceneKeyframe]:
    if not thumbnail_paths:
        return []
    count = len(thumbnail_paths)
    keyframes: list[SceneKeyframe] = []
    for idx, raw_path in enumerate(thumbnail_paths):
        path = Path(raw_path)
        time_ms = round(((idx + 0.5) / count) * duration_ms, 2)
        descriptor = tagger.tag_keyframe(path, time_ms)
        keyframes.append(
            SceneKeyframe(
                id=f"{asset_id}_kf_{idx:02d}",
                timeMs=time_ms,
                thumbnailPath=str(path),
                descriptor=descriptor,
            )
        )
    return keyframes
