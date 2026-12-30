from __future__ import annotations

import subprocess
from pathlib import Path

from media_worker.analysis import analyze_media_asset, detect_beats, detect_silences
from media_worker.config import WorkerConfig


def _create_synthetic_video(out_path: Path) -> Path:
    """Generates a 2.5s MP4 with color bars and tone-silence-tone audio via FFmpeg."""
    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "testsrc=duration=2.5:size=320x180:rate=25",
        "-f",
        "lavfi",
        "-i",
        "aevalsrc=if(between(t\\,0.6\\,1.2)\\,0\\,0.5*sin(2*PI*440*t)):s=16000:d=2.5",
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


def test_analyze_media_asset_and_cache(tmp_path: Path) -> None:
    video = _create_synthetic_video(tmp_path / "sample.mp4")
    cfg = WorkerConfig(
        cache_dir=tmp_path / "cache",
        proxy_width=240,
        thumbnail_count=4,
        waveform_bins=64,
    )

    asset, hit1 = analyze_media_asset(video, cfg, asset_id="clip_demo")
    assert hit1 is False
    assert asset.id == "clip_demo"
    assert asset.width == 320
    assert asset.height == 180
    assert asset.hasAudio is True
    assert 2200 <= asset.durationMs <= 2800
    assert asset.proxyPath is not None and Path(asset.proxyPath).exists()
    assert len(asset.thumbnailStrip) == 4
    assert len(asset.waveformPeaks) == 64
    assert len(asset.analysis.keyframes) == 4
    assert len(asset.analysis.scenes) == 4
    assert len(asset.analysis.transcript) > 0
    assert len(asset.analysis.silences) >= 1

    # Second run must hit SHA-256 disk cache
    asset_cached, hit2 = analyze_media_asset(video, cfg, asset_id="clip_demo_2")
    assert hit2 is True
    assert asset_cached.id == "clip_demo_2"
    assert asset_cached.contentHash == asset.contentHash


def test_detect_silences_and_beats_on_pulsed_wav(tmp_path: Path) -> None:
    wav_path = tmp_path / "pulse.wav"
    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "aevalsrc=if(lt(mod(t\\,0.5)\\,0.08)\\,0.8*sin(2*PI*220*t)\\,0):s=16000:d=3.0",
        "-ac",
        "1",
        "-sample_fmt",
        "s16",
        str(wav_path),
    ]
    subprocess.run(cmd, capture_output=True, text=True, check=True)

    silences = detect_silences(wav_path, threshold_db=-35.0, min_silence_ms=250.0)
    assert len(silences) >= 4

    beat_info = detect_beats(wav_path, prefer_librosa=False)
    assert len(beat_info.beats_ms) >= 4
    assert beat_info.bpm is not None
    assert 100.0 <= beat_info.bpm <= 140.0
