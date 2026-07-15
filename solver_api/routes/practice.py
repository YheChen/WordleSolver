"""Practice mode: play a real Wordle game against a hidden answer.

The game is fully stateless (serverless-safe): ``/new`` picks a random answer
and returns it obfuscated inside an opaque token. The client sends that token
back with each guess; the server decodes it, validates the guess against the
word list, and returns the Wordle feedback. The plaintext answer is never sent
until the player asks to reveal it (a loss or giving up).
"""

from __future__ import annotations

import base64
import random

from fastapi import APIRouter, HTTPException

from ..models.schemas import (
    PracticeGuessRequest,
    PracticeGuessResponse,
    PracticeNewRequest,
    PracticeNewResponse,
    PracticeRevealRequest,
    PracticeRevealResponse,
)
from ..solver.engine import get_engine
from ..solver.patterns import ALL_GREEN, feedback_code, pattern_to_string

router = APIRouter(prefix="/api/practice", tags=["practice"])

MAX_GUESSES = 6
WORD_LENGTH = 5

# Lightweight, reversible obfuscation. Not security: it just keeps the answer
# from being plainly visible in the network payload so players do not spoil
# their own game by glancing at it.
_KEY = b"wordle-practice-v1"


def _xor(data: bytes) -> bytes:
    return bytes(b ^ _KEY[i % len(_KEY)] for i, b in enumerate(data))


def _encode(word: str) -> str:
    return base64.urlsafe_b64encode(_xor(word.encode("ascii"))).decode("ascii")


def _decode(token: str) -> str:
    try:
        word = _xor(base64.urlsafe_b64decode(token.encode("ascii"))).decode("ascii")
    except Exception as exc:  # malformed / tampered token
        raise HTTPException(status_code=400, detail="Invalid game token.") from exc
    if len(word) != WORD_LENGTH or not word.isalpha():
        raise HTTPException(status_code=400, detail="Invalid game token.")
    return word


@router.post("/new", response_model=PracticeNewResponse)
def new_game(req: PracticeNewRequest) -> PracticeNewResponse:
    engine = get_engine()
    rng = random.Random(req.seed) if req.seed is not None else random
    answer = rng.choice(engine.answers)
    return PracticeNewResponse(
        token=_encode(answer), max_guesses=MAX_GUESSES, word_length=WORD_LENGTH
    )


@router.post("/guess", response_model=PracticeGuessResponse)
def guess(req: PracticeGuessRequest) -> PracticeGuessResponse:
    engine = get_engine()
    word = req.guess.strip().lower()
    if len(word) != WORD_LENGTH or not word.isalpha() or word not in engine.guess_index:
        return PracticeGuessResponse(valid=False, pattern=None, solved=False)
    answer = _decode(req.token)
    code = feedback_code(word, answer)
    return PracticeGuessResponse(
        valid=True, pattern=pattern_to_string(code), solved=code == ALL_GREEN
    )


@router.post("/reveal", response_model=PracticeRevealResponse)
def reveal(req: PracticeRevealRequest) -> PracticeRevealResponse:
    return PracticeRevealResponse(answer=_decode(req.token).upper())
