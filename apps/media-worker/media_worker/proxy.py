from __future__ import annotations

import array
import subprocess
import wave
from pathlib import Path


def generate_proxy_video(
    source_path: Path,
    output_path: Path,
    width: int = 640,
    ffmpeg_bin: str = "ffmpeg",
) -> Path:
    """Generates a lightweight H.264 proxy video for smooth browser scrubbing."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    if output_path.exists() and output_path.stat().st_size > 0:
        return output_path

    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(source_path),
        "-vf",
        f"scale='min({width},iw)':-2",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "28",
        "-g",
        "15",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "96k",
        "-movflags",
        "+faststart",
        str(output_path),
    ]
    subprocess.run(cmd, capture_output=True, text=True, check=True)
    return output_path


def extract_thumbnail_strip(
    source_path: Path,
    output_dir: Path,
    duration_ms: float,
    count: int = 8,
    width: int = 240,
    ffmpeg_bin: str = "ffmpeg",
) -> list[str]:
    """Extracts evenly spaced JPEG thumbnails across a video's duration."""
    output_dir.mkdir(parents=True, exist_ok=True)
    existing = sorted(output_dir.glob("thumb_*.jpg"))
    if existing:
        return [str(p) for p in existing]

    total_sec = max(duration_ms / 1000.0, 0.2)
    effective_count = max(1, count)
    paths: list[str] = []

    for idx in range(effective_count):
        ratio = (idx + 0.5) / effective_count
        timestamp = min(total_sec * ratio, max(0.0, total_sec - 0.05))
        out_file = output_dir / f"thumb_{idx:02d}.jpg"
        cmd = [
            ffmpeg_bin,
            "-y",
            "-ss",
            f"{timestamp:.3f}",
            "-i",
            str(source_path),
            "-frames:v",
            "1",
            "-vf",
            f"scale='min({width},iw)':-2",
            "-q:v",
            "5",
            str(out_file),
        ]
        subprocess.run(cmd, capture_output=True, text=True, check=True)
        if out_file.exists():
            paths.append(str(out_file))
    return paths


def extract_mono_wav(
    source_path: Path,
    output_wav: Path,
    sample_rate: int = 16000,
    ffmpeg_bin: str = "ffmpeg",
) -> Path:
    """Extracts a mono 16-bit PCM WAV for waveform, silence, beat, and Whisper analysis."""
    output_wav.parent.mkdir(parents=True, exist_ok=True)
    if output_wav.exists() and output_wav.stat().st_size > 44:
        return output_wav

    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(source_path),
        "-vn",
        "-ac",
        "1",
        "-ar",
        str(sample_rate),
        "-sample_fmt",
        "s16",
        str(output_wav),
    ]
    subprocess.run(cmd, capture_output=True, text=True, check=True)
    return output_wav


def compute_waveform_peaks(wav_path: Path, bins: int = 128) -> list[float]:
    """Computes normalized peak amplitude values in [-1, 1] from a mono 16-bit WAV."""
    if not wav_path.exists():
        return []
    with wave.open(str(wav_path), "rb") as wf:
        raw = wf.readframes(wf.getnframes())
    if not raw:
        return []

    samples = array.array("h")
    samples.frombytes(raw)
    total = len(samples)
    if total == 0:
        return []

    num_bins = max(1, min(bins, total))
    step = total / num_bins
    peaks: list[float] = []
    for i in range(num_bins):
        start = int(i * step)
        end = max(start + 1, int((i + 1) * step))
        segment = samples[start:end]
        max_abs = max((abs(s) for s in segment), default=0)
        peaks.append(round(min(1.0, max_abs / 32768.0), 4))
    return peaks
