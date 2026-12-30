from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

TranscriptBackend = Literal["mock", "faster_whisper", "openai_api"]
VlmBackend = Literal["mock", "openai_compat"]


@dataclass(frozen=True)
class WorkerConfig:
    cache_dir: Path = field(
        default_factory=lambda: Path(os.getenv("DROPCUT_CACHE_DIR", ".dropcut-cache"))
    )
    ffmpeg_bin: str = field(default_factory=lambda: os.getenv("DROPCUT_FFMPEG_BIN", "ffmpeg"))
    ffprobe_bin: str = field(default_factory=lambda: os.getenv("DROPCUT_FFPROBE_BIN", "ffprobe"))
    transcript_backend: TranscriptBackend = field(
        default_factory=lambda: os.getenv("DROPCUT_TRANSCRIPT_BACKEND", "mock")  # type: ignore[return-value]
    )
    whisper_model: str = field(default_factory=lambda: os.getenv("DROPCUT_WHISPER_MODEL", "base"))
    vlm_backend: VlmBackend = field(
        default_factory=lambda: os.getenv("DROPCUT_VLM_BACKEND", "mock")  # type: ignore[return-value]
    )
    vlm_api_base: str = field(
        default_factory=lambda: os.getenv("DROPCUT_VLM_API_BASE", "https://api.openai.com/v1")
    )
    vlm_api_key: str = field(default_factory=lambda: os.getenv("DROPCUT_VLM_API_KEY", ""))
    vlm_model: str = field(default_factory=lambda: os.getenv("DROPCUT_VLM_MODEL", "gpt-4o-mini"))
    openai_api_key: str = field(default_factory=lambda: os.getenv("OPENAI_API_KEY", ""))
    proxy_width: int = 640
    thumbnail_count: int = 8
    waveform_bins: int = 128

    def ensure_cache_dir(self) -> Path:
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        return self.cache_dir
