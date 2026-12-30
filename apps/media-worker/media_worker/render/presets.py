from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ExportPreset:
    id: str
    name: str
    width: int
    height: int
    fps: float
    video_codec: str
    audio_codec: str
    crf: int
    preset: str
    audio_bitrate: str
    pix_fmt: str = "yuv420p"


EXPORT_PRESETS: dict[str, ExportPreset] = {
    "youtube_1080p": ExportPreset(
        id="youtube_1080p",
        name="YouTube 1080p (16:9 H.264)",
        width=1920,
        height=1080,
        fps=30,
        video_codec="libx264",
        audio_codec="aac",
        crf=20,
        preset="medium",
        audio_bitrate="192k",
    ),
    "reels_1080x1920": ExportPreset(
        id="reels_1080x1920",
        name="Reels / Shorts 1080x1920 (9:16 H.264)",
        width=1080,
        height=1920,
        fps=30,
        video_codec="libx264",
        audio_codec="aac",
        crf=20,
        preset="medium",
        audio_bitrate="192k",
    ),
    "h265_1080p": ExportPreset(
        id="h265_1080p",
        name="Archive 1080p (H.265)",
        width=1920,
        height=1080,
        fps=30,
        video_codec="libx265",
        audio_codec="aac",
        crf=22,
        preset="medium",
        audio_bitrate="192k",
    ),
    "draft_720p": ExportPreset(
        id="draft_720p",
        name="Fast Draft 720p (H.264)",
        width=1280,
        height=720,
        fps=30,
        video_codec="libx264",
        audio_codec="aac",
        crf=27,
        preset="veryfast",
        audio_bitrate="128k",
    ),
}


def get_export_preset(preset_id: str) -> ExportPreset:
    if preset_id not in EXPORT_PRESETS:
        raise ValueError(f"Unknown export preset '{preset_id}'. Available: {', '.join(EXPORT_PRESETS)}")
    return EXPORT_PRESETS[preset_id]
