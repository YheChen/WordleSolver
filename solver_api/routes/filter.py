"""Candidate filtering endpoint."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..models.schemas import FilterRequest, FilterResponse
from ..solver import service

router = APIRouter(prefix="/api", tags=["filter"])


@router.post("/filter", response_model=FilterResponse)
def filter_candidates(req: FilterRequest) -> FilterResponse:
    try:
        result = service.filter_words([g.model_dump() for g in req.guesses])
    except service.SolverError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return FilterResponse(**result)
