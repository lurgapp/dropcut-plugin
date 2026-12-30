from __future__ import annotations

import array
import math
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from lurgcut_schema import SilenceInterval


@dataclass(frozen=True)
class BeatAnalysis:
    beats_ms: list[float]
    downbeats_ms: list[float]
    bpm: Optional[float]


def _read_mono_pcm(wav_path: Path) -> tuple[array.array, int]:
    with wave.open(str(wav_path), "rb") as wf:
        sample_rate = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    samples = array.array("h")
    samples.frombytes(raw)
    return samples, sample_rate


def _rms_db(segment: array.array) -> float:
    if not segment:
        return -96.0
    mean_sq = sum(s * s for s in segment) / len(segment)
    rms = math.sqrt(mean_sq) / 32768.0
    if rms <= 1e-6:
        return -96.0
    return 20.0 * math.log10(rms)


def detect_silences(
    wav_path: Path,
    threshold_db: float = -35.0,
    min_silence_ms: float = 220.0,
    window_ms: float = 20.0,
) -> list[SilenceInterval]:
    """Detects silence intervals from a mono 16-bit PCM WAV using RMS energy."""
    if not wav_path.exists():
        return []
    samples, sample_rate = _read_mono_pcm(wav_path)
    if not samples or sample_rate <= 0:
        return []

    win_size = max(1, int(sample_rate * (window_ms / 1000.0)))
    intervals: list[SilenceInterval] = []
    silence_start: Optional[int] = None
    max_db_in_silence = -96.0

    for offset in range(0, len(samples), win_size):
        seg = samples[offset : offset + win_size]
        db = _rms_db(seg)
        is_silent = db < threshold_db
        if is_silent:
            if silence_start is None:
                silence_start = offset
                max_db_in_silence = db
            else:
                max_db_in_silence = max(max_db_in_silence, db)
        elif silence_start is not None:
            dur_ms = ((offset - silence_start) / sample_rate) * 1000.0
            if dur_ms >= min_silence_ms:
                intervals.append(
                    SilenceInterval(
                        startMs=round((silence_start / sample_rate) * 1000.0, 2),
                        endMs=round((offset / sample_rate) * 1000.0, 2),
                        durationMs=round(dur_ms, 2),
                        peakDb=round(max_db_in_silence, 2),
                    )
                )
            silence_start = None

    if silence_start is not None:
        end_sample = len(samples)
        dur_ms = ((end_sample - silence_start) / sample_rate) * 1000.0
        if dur_ms >= min_silence_ms:
            intervals.append(
                SilenceInterval(
                    startMs=round((silence_start / sample_rate) * 1000.0, 2),
                    endMs=round((end_sample / sample_rate) * 1000.0, 2),
                    durationMs=round(dur_ms, 2),
                    peakDb=round(max_db_in_silence, 2),
                )
            )
    return intervals


def _detect_beats_librosa(wav_path: Path) -> Optional[BeatAnalysis]:
    try:
        import librosa  # type: ignore[import-not-found]
    except ImportError:
        return None

    y, sr = librosa.load(str(wav_path), sr=None, mono=True)
    tempo, beat_frames = librosa.beat.beat_track(y=y, sr=sr)
    beat_times = librosa.frames_to_time(beat_frames, sr=sr)
    beats_ms = [round(float(t) * 1000.0, 2) for t in beat_times]
    bpm_val = float(tempo[0]) if hasattr(tempo, "__len__") else float(tempo)
    downbeats_ms = beats_ms[::4]
    return BeatAnalysis(
        beats_ms=beats_ms,
        downbeats_ms=downbeats_ms,
        bpm=round(bpm_val, 2) if bpm_val > 0 else None,
    )


def detect_beats(wav_path: Path, prefer_librosa: bool = True) -> BeatAnalysis:
    """Detects beats, downbeats, and estimated BPM using librosa if available or RMS onset flux."""
    if not wav_path.exists():
        return BeatAnalysis(beats_ms=[], downbeats_ms=[], bpm=None)

    if prefer_librosa:
        librosa_result = _detect_beats_librosa(wav_path)
        if librosa_result is not None:
            return librosa_result

    samples, sample_rate = _read_mono_pcm(wav_path)
    if len(samples) < sample_rate // 4 or sample_rate <= 0:
        return BeatAnalysis(beats_ms=[], downbeats_ms=[], bpm=None)

    hop_ms = 25.0
    hop_size = max(1, int(sample_rate * (hop_ms / 1000.0)))
    energies: list[float] = []
    for offset in range(0, len(samples), hop_size):
        seg = samples[offset : offset + hop_size]
        if not seg:
            continue
        rms = math.sqrt(sum(s * s for s in seg) / len(seg)) / 32768.0
        energies.append(rms)

    if len(energies) < 3:
        return BeatAnalysis(beats_ms=[], downbeats_ms=[], bpm=None)

    flux = [0.0]
    for i in range(1, len(energies)):
        flux.append(max(0.0, energies[i] - energies[i - 1]))

    mean_flux = sum(flux) / len(flux)
    variance = sum((v - mean_flux) ** 2 for v in flux) / len(flux)
    threshold = max(0.015, mean_flux + 1.15 * math.sqrt(variance))
    min_gap_hops = max(1, int(250.0 / hop_ms))

    beats_ms: list[float] = []
    last_beat_hop = -min_gap_hops
    for i in range(1, len(flux) - 1):
        if i - last_beat_hop < min_gap_hops:
            continue
        if flux[i] >= threshold and flux[i] >= flux[i - 1] and flux[i] >= flux[i + 1]:
            beats_ms.append(round(i * hop_ms, 2))
            last_beat_hop = i

    bpm: Optional[float] = None
    if len(beats_ms) >= 2:
        intervals = [b - a for a, b in zip(beats_ms, beats_ms[1:]) if 250.0 <= (b - a) <= 2000.0]
        if intervals:
            intervals.sort()
            median_ms = intervals[len(intervals) // 2]
            bpm = round(60000.0 / median_ms, 2)

    return BeatAnalysis(beats_ms=beats_ms, downbeats_ms=beats_ms[::4], bpm=bpm)
