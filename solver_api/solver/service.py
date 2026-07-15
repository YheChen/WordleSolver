"""High-level solver operations used by the API routes.

Wraps :class:`WordleEngine` with input normalisation, result caching, the
explanation generator and the benchmark simulator. Routes stay thin: they parse
request models, call one of these functions and serialise the result.
"""

from __future__ import annotations

import math
import time
from functools import lru_cache

import numpy as np
import pandas as pd

from .engine import Constraint, GuessScore, get_engine
from .patterns import (
    ALL_GREEN,
    build_pattern_matrix,
    pattern_to_string,
    string_to_pattern,
)

MAX_CANDIDATES_RETURNED = 300


class SolverError(ValueError):
    """Raised for invalid user input (mapped to HTTP 400 by the routes)."""


# --------------------------------------------------------------- normalising

def _normalise_constraints(raw_guesses: list[dict | tuple]) -> tuple[Constraint, ...]:
    """Validate and canonicalise the played guesses into Constraint tuples."""
    engine = get_engine()
    out: list[Constraint] = []
    for item in raw_guesses:
        if isinstance(item, dict):
            word = str(item.get("guess", "")).strip().lower()
            pattern_raw = item.get("pattern", "")
        else:
            word, pattern_raw = item
            word = str(word).strip().lower()

        if len(word) != 5 or not word.isalpha():
            raise SolverError(f"'{word}' is not a valid 5-letter word")
        if word not in engine.guess_index:
            raise SolverError(f"'{word}' is not in the allowed word list")

        if isinstance(pattern_raw, int):
            pattern = pattern_raw
            if not 0 <= pattern < 243:
                raise SolverError(f"pattern code {pattern} out of range")
        else:
            try:
                pattern = string_to_pattern(str(pattern_raw))
            except ValueError as exc:
                raise SolverError(str(exc)) from exc

        out.append(Constraint(guess=word, pattern=pattern))
    return tuple(out)


# ------------------------------------------------------------------- caching

@lru_cache(maxsize=2048)
def _solve_cached(
    constraints: tuple[Constraint, ...],
    top_n: int,
    hard_mode: bool,
    answers_only: bool,
) -> dict:
    engine = get_engine()
    solved = bool(constraints) and constraints[-1].pattern == ALL_GREEN
    cand_idx = engine.filter_candidates(list(constraints))
    n = int(len(cand_idx))

    # Fall back to the full valid-word list when the curated answer snapshot is
    # exhausted, so a real answer outside it (e.g. a word NYT added later) is
    # still found instead of a false "no words remain".
    if n == 0 and bool(constraints):
        full_idx = engine.filter_candidates_full(list(constraints))
        if full_idx.size > 0:
            ranked = engine.rank_guesses_full(
                full_idx, top_n=top_n, hard_mode=hard_mode, answers_only=answers_only
            )
            words = engine.candidate_words_full(full_idx)
            fn = int(full_idx.size)
            return {
                "recommendation": _score_dict(ranked[0]) if ranked else None,
                "candidates_remaining": fn,
                "top_guesses": [_score_dict(g) for g in ranked],
                "candidates": words[:MAX_CANDIDATES_RETURNED],
                "candidates_truncated": fn > MAX_CANDIDATES_RETURNED,
                "solved": solved,
                "expanded_search": True,
            }

    ranked = engine.rank_guesses(
        list(constraints),
        cand_idx,
        top_n=top_n,
        hard_mode=hard_mode,
        answers_only=answers_only,
    )

    recommendation = ranked[0] if ranked else None
    candidates = engine.candidate_words(cand_idx)

    return {
        "recommendation": _score_dict(recommendation) if recommendation else None,
        "candidates_remaining": n,
        "top_guesses": [_score_dict(g) for g in ranked],
        "candidates": candidates[:MAX_CANDIDATES_RETURNED],
        "candidates_truncated": n > MAX_CANDIDATES_RETURNED,
        "solved": solved,
        "expanded_search": False,
    }


def _score_dict(s: GuessScore) -> dict:
    return {
        "word": s.word,
        "entropy": round(s.entropy, 4),
        "expected_remaining": round(s.expected_remaining, 2),
        "is_possible_answer": s.is_possible_answer,
    }


# --------------------------------------------------------------- operations

def solve_next(
    raw_guesses: list,
    top_n: int = 12,
    hard_mode: bool = False,
    answers_only: bool = False,
) -> dict:
    t0 = time.perf_counter()
    constraints = _normalise_constraints(raw_guesses)
    result = dict(_solve_cached(constraints, top_n, hard_mode, answers_only))
    result["elapsed_ms"] = round((time.perf_counter() - t0) * 1000, 2)
    return result


def filter_words(raw_guesses: list) -> dict:
    t0 = time.perf_counter()
    constraints = _normalise_constraints(raw_guesses)
    engine = get_engine()
    cand_idx = engine.filter_candidates(list(constraints))
    words = engine.candidate_words(cand_idx)
    expanded = False
    if len(words) == 0 and constraints:
        full_idx = engine.filter_candidates_full(list(constraints))
        if full_idx.size > 0:
            words = engine.candidate_words_full(full_idx)
            expanded = True
    return {
        "count": len(words),
        "candidates": words[:MAX_CANDIDATES_RETURNED],
        "truncated": len(words) > MAX_CANDIDATES_RETURNED,
        "expanded_search": expanded,
        "elapsed_ms": round((time.perf_counter() - t0) * 1000, 2),
    }


def explain(
    raw_guesses: list,
    candidate_guess: str | None = None,
    hard_mode: bool = False,
    answers_only: bool = False,
) -> dict:
    t0 = time.perf_counter()
    constraints = _normalise_constraints(raw_guesses)
    engine = get_engine()
    cand_idx = engine.filter_candidates(list(constraints))
    n = int(len(cand_idx))

    # Same full-list fallback as solve_next (see _solve_cached).
    expanded = False
    full_idx = None
    if n == 0 and constraints:
        full_idx = engine.filter_candidates_full(list(constraints))
        expanded = full_idx.size > 0

    if n == 0 and not expanded:
        raise SolverError(
            "No candidate words remain. The feedback so far is contradictory."
        )

    if expanded:
        ncand = int(full_idx.size)
        ranked = engine.rank_guesses_full(
            full_idx, top_n=8, hard_mode=hard_mode, answers_only=answers_only
        )
        cand_word_set = set(engine.candidate_words_full(full_idx))
    else:
        ncand = n
        ranked = engine.rank_guesses(
            list(constraints),
            cand_idx,
            top_n=8,
            hard_mode=hard_mode,
            answers_only=answers_only,
        )
        cand_word_set = set(engine.candidate_words(cand_idx))

    # Pick the guess to explain: the requested word, else the top recommendation.
    target: GuessScore | None = None
    if candidate_guess:
        word = candidate_guess.strip().lower()
        if word not in engine.guess_index:
            raise SolverError(f"'{candidate_guess}' is not in the allowed word list")
        target = next((g for g in ranked if g.word == word), None)
        if target is None:
            # Score this specific word even if it's outside the top list.
            gcode = engine._guess_codes[engine.guess_index[word]][None, :]
            if expanded:
                sub = build_pattern_matrix(gcode, engine._guess_codes[full_idx])
            else:
                sub = engine.matrix[engine.guess_index[word]][cand_idx][None, :]
            ent, exp = engine._entropy_for_guesses(sub, None)
            target = GuessScore(
                word=word,
                entropy=float(ent[0]),
                expected_remaining=float(exp[0]),
                is_possible_answer=word in cand_word_set,
            )
    else:
        target = ranked[0] if ranked else None

    if target is None:
        raise SolverError("Unable to score a recommendation.")

    if expanded:
        dist = engine.pattern_distribution_full(target.word, full_idx, top=6)
    else:
        dist = engine.pattern_distribution(target.word, cand_idx, top=6)
    total_bits = math.log2(ncand) if ncand > 0 else 0.0
    distribution = [
        {
            "pattern": pattern_to_string(code),
            "pattern_code": code,
            "count": count,
            "probability": round(count / ncand, 4),
        }
        for code, count in dist
    ]

    return {
        "word": target.word,
        "entropy": round(target.entropy, 4),
        "is_possible_answer": target.is_possible_answer,
        "candidates_before": ncand,
        "expected_remaining": round(target.expected_remaining, 2),
        "total_bits_before": round(total_bits, 4),
        "bits_after": round(max(total_bits - target.entropy, 0.0), 4),
        "pattern_distribution": distribution,
        "alternatives": [_score_dict(g) for g in ranked[:5]],
        "explanation": _build_explanation(target, ncand, total_bits, distribution),
        "expanded_search": expanded,
        "elapsed_ms": round((time.perf_counter() - t0) * 1000, 2),
    }


def _build_explanation(
    target: GuessScore,
    n: int,
    total_bits: float,
    distribution: list[dict],
) -> str:
    if n == 1:
        return (
            f"Only one possible answer remains, so **{target.word.upper()}** is "
            f"guaranteed correct."
        )

    parts: list[str] = []
    parts.append(
        f"There are **{n:,} possible answers** left "
        f"(≈{total_bits:.2f} bits of uncertainty)."
    )
    parts.append(
        f"Guessing **{target.word.upper()}** is expected to reveal "
        f"**{target.entropy:.2f} bits** of information, the most of any allowed "
        f"word, splitting those {n:,} candidates into many small feedback "
        f"groups so that on average only about **{target.expected_remaining:.1f}** "
        f"candidates would remain afterwards."
    )
    if distribution:
        top = distribution[0]
        parts.append(
            f"Its most likely feedback pattern `{top['pattern']}` occurs for "
            f"{top['count']} of the {n:,} candidates "
            f"({top['probability'] * 100:.1f}%)."
        )
    if target.is_possible_answer:
        parts.append(
            "It is also itself a possible answer, so there's a chance it solves "
            "the puzzle outright."
        )
    else:
        parts.append(
            "Although it can't be the answer itself, it is the strongest "
            "**probe**: maximising information now tends to minimise the total "
            "number of guesses."
        )
    return " ".join(parts)


# ------------------------------------------------------------------ benchmark

def benchmark(
    sample_size: int = 50,
    first_guess: str | None = None,
    hard_mode: bool = False,
    max_guesses: int = 6,
    seed: int = 42,
) -> dict:
    """Simulate full games over a random sample of answers."""
    t0 = time.perf_counter()
    engine = get_engine()
    sample_size = max(1, min(sample_size, len(engine.answers)))

    opening = (first_guess or engine.best_first_guess().word).strip().lower()
    if opening not in engine.guess_index:
        raise SolverError(f"'{first_guess}' is not in the allowed word list")

    rng = np.random.default_rng(seed)
    targets = rng.choice(len(engine.answers), size=sample_size, replace=False)

    records: list[dict] = []
    sample_paths: list[dict] = []
    for ti in targets:
        target_word = engine.answers[int(ti)]
        path = _play_game(engine, target_word, opening, hard_mode, max_guesses)
        turns = len(path)
        solved = path[-1] == target_word and turns <= max_guesses
        records.append({"answer": target_word, "turns": turns, "solved": solved})
        if len(sample_paths) < 8:
            sample_paths.append(
                {"answer": target_word, "guesses": turns, "solved": solved, "path": path}
            )

    # Aggregate with pandas for clean, vectorised summary statistics.
    df = pd.DataFrame.from_records(records)
    wins_df = df[df["solved"]]
    wins = int(wins_df.shape[0])
    failures = int(df.shape[0] - wins)

    counts = wins_df["turns"].value_counts().to_dict()
    distribution = {str(i): int(counts.get(i, 0)) for i in range(1, max_guesses + 1)}

    return {
        "first_guess": opening,
        "hard_mode": hard_mode,
        "games_played": int(df.shape[0]),
        "wins": wins,
        "failures": failures,
        "win_rate": round(wins / sample_size, 4),
        "avg_guesses": round(float(wins_df["turns"].mean()), 4) if wins else None,
        "max_guesses_seen": int(wins_df["turns"].max()) if wins else 0,
        "distribution": distribution,
        "sample": sample_paths,
        "elapsed_ms": round((time.perf_counter() - t0) * 1000, 2),
    }


def _play_game(
    engine,
    target: str,
    opening: str,
    hard_mode: bool,
    max_guesses: int,
) -> list[str]:
    from .patterns import feedback_code

    constraints: list[Constraint] = []
    path: list[str] = []
    guess = opening
    for _turn in range(max_guesses):
        path.append(guess)
        code = feedback_code(guess, target)
        if code == ALL_GREEN:
            return path
        constraints.append(Constraint(guess=guess, pattern=code))
        cand_idx = engine.filter_candidates(constraints)
        if len(cand_idx) == 0:
            return path
        ranked = engine.rank_guesses(
            constraints, cand_idx, top_n=1, hard_mode=hard_mode
        )
        if not ranked:
            return path
        guess = ranked[0].word
    # Loop exhausted all attempts without an all-green: a loss.
    return path
