from __future__ import annotations

import os

import uvicorn

from .api import create_app

app = create_app()


def main() -> None:
    host = os.getenv("DROPCUT_WORKER_HOST", "127.0.0.1")
    port = int(os.getenv("DROPCUT_WORKER_PORT", "8765"))
    uvicorn.run("media_worker.main:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    main()
