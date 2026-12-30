from __future__ import annotations

from pathlib import Path
from typing import Protocol

import httpx
from lurgcut_schema import TranscriptWord

from ..config import WorkerConfig


class TranscriptProvider(Protocol):
    def transcribe(self, wav_path: Path, duration_ms: float) -> list[TranscriptWord]: ...


class MockTranscriptProvider:
    """Deterministic stub provider for offline tests without Whisper weights or API keys."""

    def transcribe(self, wav_path: Path, duration_ms: float) -> list[TranscriptWord]:
        if duration_ms < 400:
            return []
        words = ["Привет", "это", "тестовый", "кадр", "Dropcut"]
        slot = min(600.0, duration_ms / len(words))
        result: list[TranscriptWord] = []
        cursor = 80.0
        for word in words:
            if cursor + 150.0 >= duration_ms:
                break
            end = min(duration_ms, cursor + slot * 0.8)
            result.append(
                TranscriptWord(
                    word=word,
                    startMs=round(cursor, 2),
                    endMs=round(end, 2),
                    confidence=0.95,
                )
            )
            cursor += slot
        return result


class FasterWhisperProvider:
    """Local faster-whisper transcription provider with word-level timestamps."""

    def __init__(self, model_name: str = "base") -> None:
        self.model_name = model_name
        self._model = None

    def _load_model(self):
        if self._model is None:
            try:
                from faster_whisper import WhisperModel  # type: ignore[import-not-found]
            except ImportError as exc:
                raise RuntimeError(
                    "faster-whisper is not installed. Install with pip install '.[analysis]' "
                    "or set DROPCUT_TRANSCRIPT_BACKEND=mock."
                ) from exc
            self._model = WhisperModel(self.model_name, compute_type="int8")
        return self._model

    def transcribe(self, wav_path: Path, duration_ms: float) -> list[TranscriptWord]:
        model = self._load_model()
        segments, _ = model.transcribe(str(wav_path), word_timestamps=True)
        words: list[TranscriptWord] = []
        for segment in segments:
            for w in segment.words or []:
                words.append(
                    TranscriptWord(
                        word=w.word.strip(),
                        startMs=round(float(w.start) * 1000.0, 2),
                        endMs=round(float(w.end) * 1000.0, 2),
                        confidence=round(max(0.0, min(1.0, float(w.probability))), 3),
                    )
                )
        return words


class OpenAITranscriptProvider:
    """BYOK OpenAI Whisper API provider returning word-level timestamps."""

    def __init__(self, api_key: str, api_base: str = "https://api.openai.com/v1") -> None:
        self.api_key = api_key
        self.api_base = api_base.rstrip("/")

    def transcribe(self, wav_path: Path, duration_ms: float) -> list[TranscriptWord]:
        if not self.api_key:
            raise RuntimeError("OPENAI_API_KEY is required for openai_api transcript backend")
        with wav_path.open("rb") as fh:
            resp = httpx.post(
                f"{self.api_base}/audio/transcriptions",
                headers={"Authorization": f"Bearer {self.api_key}"},
                files={"file": (wav_path.name, fh, "audio/wav")},
                data={
                    "model": "whisper-1",
                    "response_format": "verbose_json",
                    "timestamp_granularities[]": "word",
                },
                timeout=120.0,
            )
            resp.raise_for_status()
            payload = resp.json()
        return [
            TranscriptWord(
                word=item["word"],
                startMs=round(float(item["start"]) * 1000.0, 2),
                endMs=round(float(item["end"]) * 1000.0, 2),
                confidence=0.95,
            )
            for item in payload.get("words", [])
        ]


def build_transcript_provider(config: WorkerConfig) -> TranscriptProvider:
    if config.transcript_backend == "faster_whisper":
        return FasterWhisperProvider(config.whisper_model)
    if config.transcript_backend == "openai_api":
        return OpenAITranscriptProvider(config.openai_api_key, config.vlm_api_base)
    return MockTranscriptProvider()
