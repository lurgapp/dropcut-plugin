from __future__ import annotations

import subprocess
from datetime import datetime, timezone
from pathlib import Path

from lurgcut_schema import (
    Clip,
    ClipAudio,
    ClipTextData,
    MediaAsset,
    ProjectMeta,
    TextHighlightWord,
    TimelineProject,
    create_default_tracks,
)

from media_worker.ffprobe import probe_media
from media_worker.render import build_ass_content, export_project


def _make_clip_file(out_path: Path, color: str, freq: int, duration: float = 2.0) -> Path:
    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        f"color=c={color}:s=320x240:r=25:d={duration}",
        "-f",
        "lavfi",
        "-i",
        f"sine=frequency={freq}:sample_rate=48000:duration={duration}",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        str(out_path),
    ]
    subprocess.run(cmd, capture_output=True, text=True, check=True)
    return out_path


def test_export_project_with_cuts_ducking_and_subtitles(tmp_path: Path) -> None:
    src_video = _make_clip_file(tmp_path / "speech.mp4", "blue", 440, duration=2.5)
    src_music = _make_clip_file(tmp_path / "music.mp4", "green", 220, duration=2.5)
    now = datetime.now(timezone.utc)

    project = TimelineProject(
        projectMeta=ProjectMeta(
            id="proj_render",
            name="Render Test",
            aspectRatio="16:9",
            width=1280,
            height=720,
            fps=30,
            activeStyle="creator",
            createdAt=now,
            updatedAt=now,
        ),
        mediaAssets=[
            MediaAsset(id="a_speech", path=str(src_video), type="video", durationMs=2500, width=320, height=240, fps=25, hasAudio=True),
            MediaAsset(id="a_music", path=str(src_music), type="audio", durationMs=2500, hasAudio=True),
        ],
        tracks=create_default_tracks(),
        clips=[
            Clip(id="v1", trackId="V1", assetId="a_speech", startMs=0, durationMs=1000, sourceInMs=0, sourceOutMs=1500, speed=1.5),
            Clip(id="v2", trackId="V1", assetId="a_speech", startMs=1000, durationMs=1000, sourceInMs=500, sourceOutMs=1500, speed=1.0),
            Clip(id="d1", trackId="A1", assetId="a_speech", startMs=0, durationMs=1500, sourceInMs=0, sourceOutMs=1500, audio=ClipAudio(fadeInMs=50, fadeOutMs=80)),
            Clip(id="m1", trackId="A4", assetId="a_music", startMs=0, durationMs=2000, sourceInMs=0, sourceOutMs=2000, audio=ClipAudio(duckingTargetDb=-22, fadeOutMs=200)),
            Clip(
                id="t1",
                trackId="T1",
                startMs=100,
                durationMs=1500,
                textData=ClipTextData(
                    text="Тестовый хук Dropcut",
                    stylePreset="bold_dynamic_captions",
                    highlightWords=[TextHighlightWord(word="Dropcut")],
                    animation="pop",
                    position="bottom",
                ),
            ),
        ],
    )

    ass_content = build_ass_content(project, 1280, 720)
    assert ass_content is not None
    assert "Dropcut" in ass_content
    assert "BoldDynamic" in ass_content

    out_mp4 = tmp_path / "final.mp4"
    result = export_project(
        project=project,
        output_path=out_mp4,
        preset_id="draft_720p",
        work_dir=tmp_path / "work",
    )
    assert out_mp4.exists()
    assert result.video_clip_count == 2
    assert result.audio_clip_count == 2
    assert result.subtitle_file is not None and result.subtitle_file.exists()

    probe = probe_media(out_mp4)
    assert probe.width == 1280
    assert probe.height == 720
    assert probe.has_video is True
    assert probe.has_audio is True
    assert 1800 <= probe.duration_ms <= 2200
