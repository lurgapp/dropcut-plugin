from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from lurgcut_schema import Clip, TimelineProject, create_default_tracks

SCHEMA_PKG = Path(__file__).resolve().parent.parent
FIXTURE_PATH = SCHEMA_PKG / "dist" / "tests" / "sample_project.lurgcut.json"


def test_python_validates_ts_fixture() -> None:
    assert FIXTURE_PATH.exists(), f"Run TS tests first to generate {FIXTURE_PATH}"
    data = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    project = TimelineProject.model_validate(data)
    assert project.schemaVersion == "1.0.0"
    assert len(project.clips) == 3
    assert project.mediaAssets[0].analysis.scenes[0].descriptor.shape == "circle"


def test_default_tracks_match_premiere_layout() -> None:
    tracks = create_default_tracks()
    assert [t.id for t in tracks] == ["V2", "V1", "T1", "A1", "A2", "A3", "A4"]


def test_clip_rejects_inverted_source_bounds() -> None:
    with pytest.raises(ValidationError):
        Clip(
            id="bad",
            trackId="V1",
            startMs=0,
            durationMs=1000,
            sourceInMs=3000,
            sourceOutMs=1000,
        )
