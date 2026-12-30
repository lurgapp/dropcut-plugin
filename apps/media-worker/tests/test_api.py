from __future__ import annotations

import subprocess
from pathlib import Path

from fastapi.testclient import TestClient

from media_worker.api import create_app
from media_worker.config import WorkerConfig


def test_api_health_presets_and_analyze(tmp_path: Path) -> None:
    app = create_app(WorkerConfig(cache_dir=tmp_path / "cache", thumbnail_count=3, proxy_width=240))
    client = TestClient(app)

    r_health = client.get("/health")
    assert r_health.status_code == 200
    assert r_health.json()["status"] == "ok"

    r_presets = client.get("/presets")
    assert r_presets.status_code == 200
    preset_ids = [p["id"] for p in r_presets.json()]
    assert "youtube_1080p" in preset_ids
    assert "reels_1080x1920" in preset_ids

    folder = tmp_path / "media"
    folder.mkdir()
    sample = folder / "clip.mp4"
    subprocess.run(
        [
            "ffmpeg", "-y",
            "-f", "lavfi", "-i", "testsrc=duration=1.2:size=320x180:rate=25",
            "-f", "lavfi", "-i", "sine=frequency=440:duration=1.2",
            "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
            "-c:a", "aac", str(sample),
        ],
        capture_output=True,
        check=True,
    )

    r_analyze = client.post("/analyze", json={"path": str(sample)})
    assert r_analyze.status_code == 200
    body = r_analyze.json()
    assert body["cache_hit"] is False
    assert body["asset"]["width"] == 320

    r_inspect = client.post("/inspect-folder", json={"folder_path": str(folder)})
    assert r_inspect.status_code == 200
    assert len(r_inspect.json()["assets"]) == 1

    r_match = client.post("/match-cuts", json={"assets": r_inspect.json()["assets"]})
    assert r_match.status_code == 200
    assert "candidates" in r_match.json()
