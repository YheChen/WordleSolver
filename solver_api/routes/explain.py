"""Recommendation explanation endpoint."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..models.schemas import ExplainRequest, ExplainResponse
from ..solver import service

router = APIRouter(prefix="/api", tags=["explain"])


@router.post("/explain", response_model=ExplainResponse)
def explain(req: ExplainRequest) -> ExplainResponse:
    try:
        result = service.explain(
            [g.model_dump() for g in req.guesses],
            candidate_guess=req.candidate_guess,
            hard_mode=req.hard_mode,
            answers_only=req.answers_only,
        )
    except service.SolverError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return ExplainResponse(**result)
