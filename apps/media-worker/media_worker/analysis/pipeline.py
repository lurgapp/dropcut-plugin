from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from lurgcut_schema import MediaAnalysis, MediaAsset, SceneSegment

from ..cache import AnalysisCache, compute_file_sha256
from ..config import WorkerConfig
from ..ffprobe import probe_media
from ..proxy import (
    compute_waveform_peaks,
    extract_mono_wav,
    extract_thumbnail_strip,
    generate_proxy_video,
)
from .audio_signal import detect_beats, detect_silences
from .transcript import build_transcript_provider
from .vlm import build_vlm_tagger, tag_thumbnails_as_keyframes

SUPPORTED_EXTENSIONS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".wav", ".mp3", ".m4a", ".aac", ".flac"}


def analyze_media_asset(
    file_path: Path,
    config: WorkerConfig,
    asset_id: Optional[str] = None,
    force_refresh: bool = False,
) -> tuple[MediaAsset, bool]:
    """
    Analyzes a media file (ffprobe, proxy, thumbnails, waveform, silences, beats,
    transcript, VLM keyframes) with SHA-256 disk caching. Returns (asset, cache_hit).
    """
    resolved = file_path.resolve()
    content_hash = compute_file_sha256(resolved)
    cache = AnalysisCache(config.ensure_cache_dir())

    if not force_refresh:
        cached = cache.get_json(content_hash, "asset")
        if cached is not None:
            asset = MediaAsset.model_validate(cached)
            if asset_id and asset.id != asset_id:
                asset = asset.model_copy(update={"id": asset_id})
            return asset, True

    probe = probe_media(resolved, ffprobe_bin=config.ffprobe_bin)
    resolved_id = asset_id or f"asset_{content_hash.split(':')[1][:10]}"
    asset_cache_dir = cache.asset_dir(content_hash)

    proxy_path_str: Optional[str] = None
    thumbnail_strip: list[str] = []
    if probe.has_video and probe.media_type == "video":
        proxy_out = generate_proxy_video(
            resolved,
            asset_cache_dir / "proxy.mp4",
            width=config.proxy_width,
            ffmpeg_bin=config.ffmpeg_bin,
        )
        proxy_path_str = str(proxy_out)
        thumbnail_strip = extract_thumbnail_strip(
            resolved,
            asset_cache_dir / "thumbs",
            duration_ms=probe.duration_ms,
            count=config.thumbnail_count,
            ffmpeg_bin=config.ffmpeg_bin,
        )

    waveform_peaks: list[float] = []
    transcript = []
    silences = []
    beats_ms: list[float] = []
    downbeats_ms: list[float] = []
    bpm: Optional[float] = None

    if probe.has_audio:
        wav_path = extract_mono_wav(
            resolved,
            asset_cache_dir / "audio_16k.wav",
            sample_rate=16000,
            ffmpeg_bin=config.ffmpeg_bin,
        )
        waveform_peaks = compute_waveform_peaks(wav_path, bins=config.waveform_bins)
        silences = detect_silences(wav_path)
        beat_info = detect_beats(wav_path)
        beats_ms = beat_info.beats_ms
        downbeats_ms = beat_info.downbeats_ms
        bpm = beat_info.bpm
        transcript_provider = build_transcript_provider(config)
        transcript = transcript_provider.transcribe(wav_path, probe.duration_ms)

    tagger = build_vlm_tagger(config)
    keyframes = tag_thumbnails_as_keyframes(
        resolved_id,
        thumbnail_strip,
        probe.duration_ms,
        tagger,
    )
    scenes: list[SceneSegment] = []
    if keyframes:
        slot = probe.duration_ms / len(keyframes)
        for idx, kf in enumerate(keyframes):
            scenes.append(
                SceneSegment(
                    id=f"{resolved_id}_scene_{idx:02d}",
                    startMs=round(idx * slot, 2),
                    endMs=round((idx + 1) * slot, 2),
                    tags=kf.descriptor.tags,
                    descriptor=kf.descriptor,
                )
            )

    analysis = MediaAnalysis(
        analyzedAt=datetime.now(timezone.utc),
        transcript=transcript,
        silences=silences,
        beatsMs=beats_ms,
        downbeatsMs=downbeats_ms,
        bpm=bpm,
        scenes=scenes,
        keyframes=keyframes,
    )

    asset = MediaAsset(
        id=resolved_id,
        path=str(resolved),
        proxyPath=proxy_path_str,
        type=probe.media_type,
        contentHash=content_hash,
        durationMs=probe.duration_ms,
        width=probe.width,
        height=probe.height,
        fps=probe.fps,
        hasAudio=probe.has_audio,
        creationTime=probe.creation_time,
        waveformPeaks=waveform_peaks,
        thumbnailStrip=thumbnail_strip,
        analysis=analysis,
    )
    cache.set_json(content_hash, "asset", asset.model_dump(mode="json"))
    return asset, False


def inspect_media_folder(folder: Path, config: WorkerConfig) -> list[MediaAsset]:
    """Scans a directory for media files and analyzes each using the content-hash cache."""
    if not folder.is_dir():
        raise NotADirectoryError(f"Not a directory: {folder}")
    assets: list[MediaAsset] = []
    for entry in sorted(folder.iterdir()):
        if entry.is_file() and entry.suffix.lower() in SUPPORTED_EXTENSIONS:
            asset, _ = analyze_media_asset(entry, config)
            assets.append(asset)
    assets.sort(key=lambda a: (a.creationTimeOverride or a.creationTime or datetime.min.replace(tzinfo=timezone.utc)))
    return assets
