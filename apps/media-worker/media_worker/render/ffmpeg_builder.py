from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from lurgcut_schema import Clip, MediaAsset, TimelineProject, Track

from .presets import ExportPreset


@dataclass(frozen=True)
class RenderPlan:
    command: list[str]
    total_duration_ms: float
    video_clip_count: int
    audio_clip_count: int


def _atempo_chain(speed: float) -> str:
    """Builds an FFmpeg atempo chain valid for any positive playback speed."""
    remaining = max(0.0625, min(16.0, speed))
    filters: list[str] = []
    while remaining > 2.0:
        filters.append("atempo=2.0")
        remaining /= 2.0
    while remaining < 0.5:
        filters.append("atempo=0.5")
        remaining /= 0.5
    filters.append(f"atempo={remaining:.4f}")
    return ",".join(filters)


def _db_to_linear(db: float) -> float:
    return round(math.pow(10.0, db / 20.0), 4)


def _escape_filter_path(path: Path) -> str:
    return str(path).replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")


def _resolve_total_duration_ms(project: TimelineProject) -> float:
    if not project.clips:
        return 1000.0
    return max(c.startMs + c.durationMs for c in project.clips)


def build_ffmpeg_render_plan(
    project: TimelineProject,
    output_path: Path,
    preset: ExportPreset,
    ass_path: Optional[Path] = None,
    ffmpeg_bin: str = "ffmpeg",
) -> RenderPlan:
    """Builds a deterministic FFmpeg command and filter_complex from a .lurgcut.json project."""
    assets_by_id: dict[str, MediaAsset] = {a.id: a for a in project.mediaAssets}
    tracks_by_id: dict[str, Track] = {t.id: t for t in project.tracks}
    any_solo = any(t.solo for t in project.tracks)

    def track_visible(track: Optional[Track]) -> bool:
        return track is not None and not track.hidden

    def track_audible(track: Optional[Track]) -> bool:
        if track is None or track.muted:
            return False
        if any_solo and not track.solo:
            return False
        return True

    video_clips: list[Clip] = []
    audio_clips: list[Clip] = []

    for clip in sorted(project.clips, key=lambda c: c.startMs):
        if not clip.assetId or clip.assetId not in assets_by_id:
            continue
        asset = assets_by_id[clip.assetId]
        track = tracks_by_id.get(clip.trackId)
        if track is None:
            continue
        if track.type in ("video", "overlay") and asset.type in ("video", "image") and track_visible(track):
            video_clips.append(clip)
        elif track.type in ("dialogue", "ambient", "sfx", "music") and asset.hasAudio and track_audible(track):
            audio_clips.append(clip)

    total_duration_ms = _resolve_total_duration_ms(project)
    total_duration_sec = max(0.1, total_duration_ms / 1000.0)
    width = preset.width
    height = preset.height
    fps = preset.fps

    # Collect unique source inputs in deterministic order
    input_paths: list[str] = []
    input_index_by_asset: dict[str, int] = {}
    for clip in [*video_clips, *audio_clips]:
        assert clip.assetId is not None
        if clip.assetId not in input_index_by_asset:
            input_index_by_asset[clip.assetId] = len(input_paths)
            input_paths.append(assets_by_id[clip.assetId].path)

    cmd: list[str] = [ffmpeg_bin, "-y"]
    for p in input_paths:
        cmd.extend(["-i", p])

    filter_parts: list[str] = [
        f"color=c=black:s={width}x{height}:r={fps}:d={total_duration_sec:.3f}[base_v]"
    ]

    # Compose video clips onto timeline canvas in track order (V1 below V2)
    video_clips.sort(key=lambda c: (-(tracks_by_id[c.trackId].order), c.startMs))
    current_v = "base_v"
    for idx, clip in enumerate(video_clips):
        assert clip.assetId is not None
        in_idx = input_index_by_asset[clip.assetId]
        src_in = clip.sourceInMs / 1000.0
        src_out = (clip.sourceOutMs if clip.sourceOutMs > clip.sourceInMs else clip.sourceInMs + clip.durationMs * clip.speed) / 1000.0
        start_s = clip.startMs / 1000.0
        end_s = (clip.startMs + clip.durationMs) / 1000.0

        scaled_w = max(2, int(round(width * clip.transform.scale)))
        scaled_h = max(2, int(round(height * clip.transform.scale)))
        x_offset = int(round(clip.transform.x * width))
        y_offset = int(round(clip.transform.y * height))

        v_label = f"vseg_{idx}"
        out_label = f"vcomp_{idx}"
        filter_parts.append(
            f"[{in_idx}:v]trim=start={src_in:.3f}:end={src_out:.3f},"
            f"setpts=(PTS-STARTPTS)/{clip.speed:.4f},"
            f"fps={fps},"
            f"scale={scaled_w}:{scaled_h}:force_original_aspect_ratio=increase,"
            f"crop={width}:{height},"
            f"setpts=PTS+{start_s:.3f}/TB[{v_label}]"
        )
        filter_parts.append(
            f"[{current_v}][{v_label}]overlay=x={x_offset}:y={y_offset}:"
            f"enable='between(t,{start_s:.3f},{end_s:.3f})':eof_action=pass[{out_label}]"
        )
        current_v = out_label

    if ass_path is not None and ass_path.exists():
        escaped_ass = _escape_filter_path(ass_path)
        filter_parts.append(f"[{current_v}]subtitles='{escaped_ass}'[v_final]")
        current_v = "v_final"

    # Build audio mixing graph with optional music ducking under dialogue (A1)
    speech_labels: list[str] = []
    music_labels: list[str] = []
    other_audio_labels: list[str] = []
    ducking_ratio = 6.0

    for idx, clip in enumerate(audio_clips):
        assert clip.assetId is not None
        track = tracks_by_id[clip.trackId]
        in_idx = input_index_by_asset[clip.assetId]
        src_in = clip.sourceInMs / 1000.0
        src_out = (clip.sourceOutMs if clip.sourceOutMs > clip.sourceInMs else clip.sourceInMs + clip.durationMs * clip.speed) / 1000.0
        dur_s = clip.durationMs / 1000.0
        delay_ms = max(0, int(round(clip.startMs)))
        gain = _db_to_linear(clip.audio.gainDb + track.volumeDb)

        a_chain = [
            f"atrim=start={src_in:.3f}:end={src_out:.3f}",
            "asetpts=PTS-STARTPTS",
            _atempo_chain(clip.speed),
            f"volume={gain}",
        ]
        if clip.audio.fadeInMs > 0:
            a_chain.append(f"afade=t=in:st=0:d={clip.audio.fadeInMs / 1000.0:.3f}")
        if clip.audio.fadeOutMs > 0:
            fade_d = min(dur_s, clip.audio.fadeOutMs / 1000.0)
            a_chain.append(f"afade=t=out:st={max(0.0, dur_s - fade_d):.3f}:d={fade_d:.3f}")
        if delay_ms > 0:
            a_chain.append(f"adelay={delay_ms}|{delay_ms}")
        a_chain.append(f"apad=whole_dur={total_duration_sec:.3f}")

        a_label = f"aseg_{idx}"
        filter_parts.append(f"[{in_idx}:a]{','.join(a_chain)}[{a_label}]")

        if track.type == "dialogue":
            speech_labels.append(a_label)
        elif track.type == "music":
            if clip.audio.duckingTargetDb is not None:
                ducking_ratio = max(2.0, min(20.0, abs(clip.audio.duckingTargetDb) / 3.0))
            music_labels.append(a_label)
        else:
            other_audio_labels.append(a_label)

    final_audio_label: Optional[str] = None
    mix_inputs: list[str] = []

    if speech_labels:
        if len(speech_labels) == 1:
            speech_bus = speech_labels[0]
        else:
            inputs = "".join(f"[{l}]" for l in speech_labels)
            filter_parts.append(f"{inputs}amix=inputs={len(speech_labels)}:normalize=0[bus_speech]")
            speech_bus = "bus_speech"
        if music_labels:
            # Split speech bus so one feeds sidechain ducking and the other feeds final mix
            filter_parts.append(f"[{speech_bus}]asplit=2[speech_mix][speech_sc]")
            mix_inputs.append("speech_mix")
            if len(music_labels) == 1:
                music_bus = music_labels[0]
            else:
                m_in = "".join(f"[{l}]" for l in music_labels)
                filter_parts.append(f"{m_in}amix=inputs={len(music_labels)}:normalize=0[bus_music]")
                music_bus = "bus_music"
            filter_parts.append(
                f"[{music_bus}][speech_sc]sidechaincompress=threshold=0.02:ratio={ducking_ratio:.1f}:"
                "attack=20:release=250[music_ducked]"
            )
            mix_inputs.append("music_ducked")
        else:
            mix_inputs.append(speech_bus)
    elif music_labels:
        mix_inputs.extend(music_labels)

    mix_inputs.extend(other_audio_labels)

    if mix_inputs:
        if len(mix_inputs) == 1:
            final_audio_label = mix_inputs[0]
        else:
            all_in = "".join(f"[{l}]" for l in mix_inputs)
            filter_parts.append(f"{all_in}amix=inputs={len(mix_inputs)}:normalize=0:duration=first[a_final]")
            final_audio_label = "a_final"

    cmd.extend(["-filter_complex", ";".join(filter_parts)])
    cmd.extend(["-map", f"[{current_v}]"])
    if final_audio_label is not None:
        cmd.extend(["-map", f"[{final_audio_label}]", "-c:a", preset.audio_codec, "-b:a", preset.audio_bitrate])
    else:
        cmd.append("-an")

    cmd.extend([
        "-c:v", preset.video_codec,
        "-preset", preset.preset,
        "-crf", str(preset.crf),
        "-pix_fmt", preset.pix_fmt,
        "-t", f"{total_duration_sec:.3f}",
        "-movflags", "+faststart",
        str(output_path),
    ])

    return RenderPlan(
        command=cmd,
        total_duration_ms=total_duration_ms,
        video_clip_count=len(video_clips),
        audio_clip_count=len(audio_clips),
    )
