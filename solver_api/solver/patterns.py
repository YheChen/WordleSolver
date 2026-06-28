"""Wordle feedback patterns and integer encoding.

A feedback pattern is the colour result of guessing a word against a target:
each of the 5 tiles is one of GREY / YELLOW / GREEN. We encode a pattern as a
base-3 integer in ``[0, 243)`` where tile ``i`` contributes ``tile * 3**i``
(little-endian, position 0 is the leftmost letter).

This module provides:
- a clean, obviously-correct *scalar* reference implementation used for
  filtering arbitrary words and for validating the vectorised builder, and
- a NumPy *vectorised* builder used to precompute the full guess x answer
  feedback table once at startup.
"""

from __future__ import annotations

import numpy as np

GREY = 0
YELLOW = 1
GREEN = 2

NUM_PATTERNS = 3**5  # 243
ALL_GREEN = NUM_PATTERNS - 1  # 242 -> every tile green (solved)

# Precomputed powers of three for the five tile positions.
_POW3 = np.array([3**i for i in range(5)], dtype=np.int64)


def feedback_code(guess: str, answer: str) -> int:
    """Return the base-3 encoded feedback for ``guess`` against ``answer``.

    Implements Wordle's exact duplicate-letter handling: greens are assigned
    first and consume the matching answer letter; yellows are then assigned
    left-to-right against the remaining (unconsumed) answer letters.
    """
    tiles = [GREY] * 5
    # answer letters still available to be matched (None once consumed)
    remaining: list[str | None] = list(answer)

    # First pass: greens.
    for i in range(5):
        if guess[i] == answer[i]:
            tiles[i] = GREEN
            remaining[i] = None

    # Second pass: yellows against the remaining letters.
    for i in range(5):
        if tiles[i] == GREEN:
            continue
        gi = guess[i]
        for j in range(5):
            if remaining[j] == gi:
                tiles[i] = YELLOW
                remaining[j] = None
                break

    code = 0
    for i in range(5):
        code += tiles[i] * (3**i)
    return code


def pattern_to_string(code: int) -> str:
    """Render a pattern code as a 5-char string of ``B``/``Y``/``G``."""
    chars = []
    for i in range(5):
        tile = (code // (3**i)) % 3
        chars.append("BYG"[tile])
    return "".join(chars)


def string_to_pattern(text: str) -> int:
    """Parse a feedback string into a pattern code.

    Accepts (case-insensitively) any mix of the following per tile:
    green: ``G`` ``2``; yellow: ``Y`` ``1``; grey: ``B`` ``X`` ``0`` ``_`` ``-`` ``.``.
    """
    text = text.strip()
    if len(text) != 5:
        raise ValueError(f"feedback must be exactly 5 tiles, got {len(text)!r}")
    code = 0
    for i, ch in enumerate(text.lower()):
        if ch in ("g", "2"):
            tile = GREEN
        elif ch in ("y", "1"):
            tile = YELLOW
        elif ch in ("b", "x", "0", "_", "-", "."):
            tile = GREY
        else:
            raise ValueError(f"invalid feedback character {ch!r} at position {i}")
        code += tile * (3**i)
    return code


def words_to_codes(words: list[str]) -> np.ndarray:
    """Convert words to an ``(n, 5)`` int8 array of 0-25 letter codes."""
    arr = np.frombuffer("".join(words).encode("ascii"), dtype=np.uint8)
    arr = arr.reshape(len(words), 5).astype(np.int8) - ord("a")
    return arr


def build_pattern_matrix(
    guess_codes: np.ndarray,
    answer_codes: np.ndarray,
    chunk: int = 1000,
) -> np.ndarray:
    """Build the ``(num_guesses, num_answers)`` uint8 matrix of pattern codes.

    Vectorised re-implementation of :func:`feedback_code`. Processed in chunks
    of guesses to bound peak memory (the intermediate equality grid is
    ``chunk x num_answers x 5 x 5``).
    """
    ng = guess_codes.shape[0]
    na = answer_codes.shape[0]
    out = np.empty((ng, na), dtype=np.uint8)

    for start in range(0, ng, chunk):
        end = min(start + chunk, ng)
        g = guess_codes[start:end]  # (gc, 5)
        gc = g.shape[0]

        # eq[g, a, i, j] == True  iff  guess[g][i] == answer[a][j]
        eq = g[:, None, :, None] == answer_codes[None, :, None, :]
        patterns = np.zeros((gc, na), dtype=np.uint8)

        # Greens: diagonal i == i. Consume both the guess and answer letter
        # at that position so they cannot also form a yellow.
        for i in range(5):
            green = eq[:, :, i, i].copy()
            patterns[green] += GREEN * (3**i)
            eq[:, :, i, :][green] = False  # consume guess letter i
            eq[:, :, :, i][green] = False  # consume answer letter i

        # Yellows: guess position i matched against answer position j (i != j
        # paths only survive since diagonals were consumed above). Greedy
        # left-to-right assignment, consuming one answer letter per match.
        for i in range(5):
            for j in range(5):
                match = eq[:, :, i, j].copy()
                if not match.any():
                    continue
                patterns[match] += YELLOW * (3**i)
                eq[:, :, i, :][match] = False  # consume guess letter i
                eq[:, :, :, j][match] = False  # consume answer letter j

        out[start:end] = patterns

    return out
