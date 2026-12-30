from __future__ import annotations

from typing import Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from ..config import WorkerConfig
from .media_ai_routes import extra_router
from .routes import router


def create_app(config: Optional[WorkerConfig] = None) -> FastAPI:
    app = FastAPI(
        title="Dropcut Studio Media Worker",
        version="0.1.0",
        description="Local media analysis, Match Cut scoring, and FFmpeg render pipeline.",
    )
    app.state.worker_config = config or WorkerConfig()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(router)
    app.include_router(extra_router)
    return app
