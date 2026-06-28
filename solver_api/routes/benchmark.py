"""Solver benchmark endpoint: simulates full games over a sample of answers."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..models.schemas import BenchmarkRequest, BenchmarkResponse
from ..solver import service

router = APIRouter(prefix="/api", tags=["benchmark"])


@router.post("/benchmark", response_model=BenchmarkResponse)
def benchmark(req: BenchmarkRequest) -> BenchmarkResponse:
    try:
        result = service.benchmark(
            sample_size=req.sample_size,
            first_guess=req.first_guess,
            hard_mode=req.hard_mode,
            seed=req.seed,
        )
    except service.SolverError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return BenchmarkResponse(**result)
