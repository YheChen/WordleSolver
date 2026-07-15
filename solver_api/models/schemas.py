"""Pydantic request/response models for the API.

Patterns are accepted as a flexible 5-character string per guess. Each tile may
be written as green: ``G``/``2``; yellow: ``Y``/``1``; grey: ``B``/``X``/``0``
(case-insensitive). Example: ``"GBYBB"``.
"""

from __future__ import annotations

from pydantic import BaseModel, Field


class GuessFeedback(BaseModel):
    guess: str = Field(..., description="A 5-letter word that was played", examples=["slate"])
    pattern: str = Field(
        ...,
        description="5-tile feedback. G/2=green, Y/1=yellow, B/X/0=grey.",
        examples=["BYGBB"],
    )


class SolveRequest(BaseModel):
    guesses: list[GuessFeedback] = Field(
        default_factory=list,
        description="Previously played guesses with their feedback, in order.",
    )
    top_n: int = Field(12, ge=1, le=50, description="How many ranked guesses to return.")
    hard_mode: bool = Field(
        False, description="Restrict recommendations to still-possible answers."
    )
    answers_only: bool = Field(
        False, description="Only consider real answer words as candidate guesses."
    )


class GuessScoreModel(BaseModel):
    word: str
    entropy: float = Field(..., description="Expected information gain in bits.")
    expected_remaining: float = Field(
        ..., description="Expected number of candidates remaining after this guess."
    )
    is_possible_answer: bool


class SolveResponse(BaseModel):
    recommendation: GuessScoreModel | None
    candidates_remaining: int
    top_guesses: list[GuessScoreModel]
    candidates: list[str]
    candidates_truncated: bool
    solved: bool
    elapsed_ms: float
    expanded_search: bool = Field(
        False,
        description="True when results come from the full word list because the "
        "curated answer list was exhausted.",
    )


class FilterRequest(BaseModel):
    guesses: list[GuessFeedback] = Field(default_factory=list)


class FilterResponse(BaseModel):
    count: int
    candidates: list[str]
    truncated: bool
    elapsed_ms: float
    expanded_search: bool = False


class ExplainRequest(BaseModel):
    guesses: list[GuessFeedback] = Field(default_factory=list)
    candidate_guess: str | None = Field(
        None,
        description="Word to explain. Defaults to the engine's top recommendation.",
    )
    hard_mode: bool = False
    answers_only: bool = False


class PatternBucket(BaseModel):
    pattern: str
    pattern_code: int
    count: int
    probability: float


class ExplainResponse(BaseModel):
    word: str
    entropy: float
    is_possible_answer: bool
    candidates_before: int
    expected_remaining: float
    total_bits_before: float
    bits_after: float
    pattern_distribution: list[PatternBucket]
    alternatives: list[GuessScoreModel]
    explanation: str
    elapsed_ms: float
    expanded_search: bool = False


class BenchmarkRequest(BaseModel):
    sample_size: int = Field(50, ge=1, le=2315, description="Number of answers to simulate.")
    first_guess: str | None = Field(
        None, description="Opening word. Defaults to the engine's optimal opener."
    )
    hard_mode: bool = False
    seed: int = Field(42, description="RNG seed for reproducible sampling.")


class GamePath(BaseModel):
    answer: str
    guesses: int
    solved: bool
    path: list[str]


class BenchmarkResponse(BaseModel):
    first_guess: str
    hard_mode: bool
    games_played: int
    wins: int
    failures: int
    win_rate: float
    avg_guesses: float | None
    max_guesses_seen: int
    distribution: dict[str, int]
    sample: list[GamePath]
    elapsed_ms: float


class HealthResponse(BaseModel):
    status: str
    answers: int
    guesses: int
    version: str
    matrix_ready: bool


# --------------------------------------------------------------- practice

class PracticeNewRequest(BaseModel):
    seed: int | None = Field(
        None, description="Optional RNG seed for a reproducible answer."
    )


class PracticeNewResponse(BaseModel):
    token: str = Field(..., description="Opaque game token encoding the hidden answer.")
    max_guesses: int
    word_length: int


class PracticeGuessRequest(BaseModel):
    token: str = Field(..., description="Token from /api/practice/new.")
    guess: str = Field(..., description="A 5-letter guess.", examples=["slate"])


class PracticeGuessResponse(BaseModel):
    valid: bool = Field(..., description="Whether the guess is an accepted word.")
    pattern: str | None = Field(
        None, description="Feedback (G/Y/B) when valid; null otherwise."
    )
    solved: bool = Field(False, description="True when the guess matches the answer.")


class PracticeRevealRequest(BaseModel):
    token: str


class PracticeRevealResponse(BaseModel):
    answer: str
