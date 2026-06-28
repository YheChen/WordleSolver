"""Next-guess recommendation endpoint."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..models.schemas import SolveRequest, SolveResponse
from ..solver import service

router = APIRouter(prefix="/api", tags=["solve"])


@router.post("/solve/next", response_model=SolveResponse)
def solve_next(req: SolveRequest) -> SolveResponse:
    try:
        result = service.solve_next(
            [g.model_dump() for g in req.guesses],
            top_n=req.top_n,
            hard_mode=req.hard_mode,
            answers_only=req.answers_only,
        )
    except service.SolverError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return SolveResponse(**result)
