from __future__ import annotations

import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from lurgcut_schema import ProjectMeta, TimelineProject, create_default_tracks

from media_worker.api import create_app
from media_worker.config import WorkerConfig


def _minimal_project() -> dict:
    now = datetime.now(timezone.utc)
    project = TimelineProject(
        projectMeta=ProjectMeta(
            id="p_ai",
            name="AI Plan Test",
            aspectRatio="16:9",
            width=1920,
            height=1080,
            fps=30,
            activeStyle="dynamic",
            createdAt=now,
            updatedAt=now,
        ),
        tracks=create_default_tracks(),
    )
    return project.model_dump(mode="json")


def test_media_stream_endpoint(tmp_path: Path) -> None:
    app = create_app(WorkerConfig(cache_dir=tmp_path / "cache"))
    client = TestClient(app)

    mp4 = tmp_path / "clip.mp4"
    subprocess.run(
        [
            "ffmpeg", "-y", "-f", "lavfi", "-i", "color=c=red:s=160x120:d=0.5",
            "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", str(mp4),
        ],
        capture_output=True,
        check=True,
    )

    r_ok = client.get("/media/file", params={"path": str(mp4)})
    assert r_ok.status_code == 200
    assert len(r_ok.content) > 0

    secret = tmp_path / "secret.txt"
    secret.write_text("nope", encoding="utf-8")
    r_forbidden = client.get("/media/file", params={"path": str(secret)})
    assert r_forbidden.status_code == 403


def test_ai_plan_requires_key_and_validates_llm_ops(tmp_path: Path) -> None:
    app = create_app(WorkerConfig(cache_dir=tmp_path / "cache"))
    client = TestClient(app)
    proj_json = _minimal_project()

    with patch.dict("os.environ", {"DROPCUT_LLM_API_KEY": "", "OPENAI_API_KEY": ""}):
        r_missing = client.post("/ai/plan", json={"prompt": "добавь маркер", "project": proj_json})
        assert r_missing.status_code == 400

    fake_llm_payload = {
        "choices": [
            {
                "message": {
                    "content": json.dumps(
                        {
                            "summary": "Добавлен маркер на хуке",
                            "reason": "маркер хука 0s",
                            "ops": [
                                {
                                    "type": "add_marker",
                                    "marker": {
                                        "id": "m_llm_1",
                                        "timeMs": 0,
                                        "kind": "hook",
                                        "label": "Hook",
                                        "createdBy": "ai",
                                    },
                                }
                            ],
                        }
                    )
                }
            }
        ]
    }
    mock_resp = MagicMock()
    mock_resp.json.return_value = fake_llm_payload
    mock_resp.raise_for_status.return_value = None

    with patch("media_worker.ai_director.httpx.post", return_value=mock_resp):
        r_ok = client.post(
            "/ai/plan",
            json={
                "prompt": "добавь хук маркер",
                "project": proj_json,
                "api_key": "sk-test-fake",
                "model": "gpt-4o-mini",
            },
        )
        assert r_ok.status_code == 200
        body = r_ok.json()
        assert len(body["ops"]) == 1
        assert body["ops"][0]["type"] == "add_marker"
        assert body["provider"] == "gpt-4o-mini"
