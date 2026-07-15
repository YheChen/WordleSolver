"""FastAPI application entry point for the Wordle Solver.

Run locally with::

    uvicorn app.main:app --reload

On startup the feedback matrix is built (or loaded from the on-disk cache) and
the optimal opening guess is warmed, so the first real request is already fast.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routes import (
    benchmark,
    explain,
    filter as filter_route,
    health,
    practice,
    solve,
)
from .solver.engine import get_engine
from .utils.config import VERSION, cors_origins

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("wordle")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Warming up Wordle engine...")
    engine = get_engine()
    best = engine.best_first_guess()
    logger.info(
        "Engine ready: %d answers, %d guesses. Optimal opener: %s (%.2f bits)",
        len(engine.answers),
        len(engine.guesses),
        best.word.upper(),
        best.entropy,
    )
    yield


app = FastAPI(
    title="Wordle Solver API",
    description=(
        "Entropy-based Wordle solver. Recommends the next guess that maximises "
        "expected information gain, with explanations and benchmarking."
    ),
    version=VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(solve.router)
app.include_router(explain.router)
app.include_router(filter_route.router)
app.include_router(benchmark.router)
app.include_router(practice.router)


@app.get("/", include_in_schema=False)
def root() -> dict:
    return {
        "name": "Wordle Solver API",
        "version": VERSION,
        "docs": "/docs",
        "endpoints": [
            "GET /health",
            "POST /api/solve/next",
            "POST /api/explain",
            "POST /api/filter",
            "POST /api/benchmark",
            "POST /api/practice/new",
            "POST /api/practice/guess",
            "POST /api/practice/reveal",
        ],
    }
