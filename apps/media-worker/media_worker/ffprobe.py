from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from datetime import datetime, timezone
from fractions import Fraction
from pathlib import Path
from typing import Optional

from lurgcut_schema import MediaAssetType


@dataclass(frozen=True)
class ProbeMetadata:
    duration_ms: float
    width: int
    height: int
    fps: float
    has_video: bool
    has_audio: bool
    media_type: MediaAssetType
    creation_time: Optional[str]


def _parse_fps(raw: Optional[str]) -> float:
    if not raw or raw in ("0/0", "0"):
        return 0.0
    try:
        return round(float(Fraction(raw)), 3)
    except (ValueError, ZeroDivisionError):
        return 0.0


def _normalize_iso_datetime(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    cleaned = raw.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    except ValueError:
        return None


def probe_media(file_path: Path, ffprobe_bin: str = "ffprobe") -> ProbeMetadata:
    """Runs ffprobe and returns normalized container/stream metadata."""
    if not file_path.exists():
        raise FileNotFoundError(f"Media file not found: {file_path}")

    cmd = [
        ffprobe_bin,
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(file_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=True)
    payload = json.loads(proc.stdout)

    fmt = payload.get("format", {})
    streams = payload.get("streams", [])

    video_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)

    duration_sec = float(fmt.get("duration") or 0.0)
    if duration_sec == 0.0 and video_stream:
        duration_sec = float(video_stream.get("duration") or 0.0)
    if duration_sec == 0.0 and audio_stream:
        duration_sec = float(audio_stream.get("duration") or 0.0)

    width = int(video_stream.get("width") or 0) if video_stream else 0
    height = int(video_stream.get("height") or 0) if video_stream else 0
    fps = _parse_fps(video_stream.get("r_frame_rate")) if video_stream else 0.0

    has_video = video_stream is not None
    has_audio = audio_stream is not None
    ext = file_path.suffix.lower()

    if ext in {".png", ".jpg", ".jpeg", ".webp"}:
        media_type: MediaAssetType = "image"
    elif has_video:
        media_type = "video"
    else:
        media_type = "audio"

    raw_creation = (
        (fmt.get("tags") or {}).get("creation_time")
        or ((video_stream.get("tags") or {}).get("creation_time") if video_stream else None)
    )
    creation_time = _normalize_iso_datetime(raw_creation)
    if creation_time is None:
        stat_mtime = datetime.fromtimestamp(file_path.stat().st_mtime, tz=timezone.utc)
        creation_time = stat_mtime.isoformat().replace("+00:00", "Z")

    return ProbeMetadata(
        duration_ms=round(duration_sec * 1000.0, 2),
        width=width,
        height=height,
        fps=fps,
        has_video=has_video,
        has_audio=has_audio,
        media_type=media_type,
        creation_time=creation_time,
    )
