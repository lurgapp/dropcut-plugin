from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any, Optional

CHUNK_SIZE = 1024 * 1024  # 1 MiB


def compute_file_sha256(file_path: Path) -> str:
    """Computes a streaming SHA-256 content hash for deterministic caching."""
    digest = hashlib.sha256()
    with file_path.open("rb") as fh:
        while chunk := fh.read(CHUNK_SIZE):
            digest.update(chunk)
    return f"sha256:{digest.hexdigest()}"


class AnalysisCache:
    """Disk cache keyed by file SHA-256 hash and cache namespace."""

    def __init__(self, root_dir: Path) -> None:
        self.root_dir = root_dir
        self.root_dir.mkdir(parents=True, exist_ok=True)

    def asset_dir(self, content_hash: str) -> Path:
        safe_key = content_hash.replace(":", "_")
        directory = self.root_dir / safe_key
        directory.mkdir(parents=True, exist_ok=True)
        return directory

    def get_json(self, content_hash: str, name: str) -> Optional[dict[str, Any]]:
        path = self.asset_dir(content_hash) / f"{name}.json"
        if not path.exists():
            return None
        return json.loads(path.read_text(encoding="utf-8"))

    def set_json(self, content_hash: str, name: str, payload: dict[str, Any]) -> Path:
        path = self.asset_dir(content_hash) / f"{name}.json"
        path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return path
