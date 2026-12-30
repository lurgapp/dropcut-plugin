from __future__ import annotations

import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Optional, Protocol

from lurgcut_schema import TimelineProject

from .ffmpeg_builder import RenderPlan, build_ffmpeg_render_plan
from .presets import get_export_preset
from .subtitles import AssSubtitleRenderer, SubtitleRenderer


class NleTimelineExporter(Protocol):
    """Future extension point for OpenTimelineIO / FCPXML export adapters."""

    def export_interchange(self, project: TimelineProject, output_path: Path) -> Path: ...


@dataclass(frozen=True)
class ExportResult:
    output_path: Path
    preset_id: str
    duration_ms: float
    video_clip_count: int
    audio_clip_count: int
    subtitle_file: Optional[Path]
    command: list[str]


def export_project(
    project: TimelineProject,
    output_path: Path,
    preset_id: str = "youtube_1080p",
    work_dir: Optional[Path] = None,
    subtitle_renderer: Optional[SubtitleRenderer] = None,
    ffmpeg_bin: str = "ffmpeg",
) -> ExportResult:
    """Renders a .lurgcut.json TimelineProject deterministically to MP4 via FFmpeg."""
    preset = get_export_preset(preset_id)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    renderer = subtitle_renderer or AssSubtitleRenderer()
    sub_dir = work_dir or output_path.parent / ".render-tmp"
    ass_path = renderer.render_overlay(project, preset.width, preset.height, sub_dir)

    plan: RenderPlan = build_ffmpeg_render_plan(
        project=project,
        output_path=output_path,
        preset=preset,
        ass_path=ass_path,
        ffmpeg_bin=ffmpeg_bin,
    )
    proc = subprocess.run(plan.command, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(
            f"FFmpeg render failed (code {proc.returncode}): {proc.stderr[-1500:]}"
        )

    return ExportResult(
        output_path=output_path,
        preset_id=preset.id,
        duration_ms=plan.total_duration_ms,
        video_clip_count=plan.video_clip_count,
        audio_clip_count=plan.audio_clip_count,
        subtitle_file=ass_path,
        command=plan.command,
    )
