"""Health and metadata endpoint."""

from __future__ import annotations

from fastapi import APIRouter

from ..models.schemas import HealthResponse
from ..solver.engine import get_engine

router = APIRouter(tags=["health"])

VERSION = "1.0.0"


# Exposed at both /health (direct/standalone) and /api/health (so the single
# "/api/*" rewrite covers it when the backend runs as a serverless function).
@router.get("/health", response_model=HealthResponse)
@router.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    engine = get_engine()
    return HealthResponse(
        status="ok",
        answers=len(engine.answers),
        guesses=len(engine.guesses),
        version=VERSION,
        matrix_ready=engine.matrix is not None,
    )
