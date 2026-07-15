"""Tests for the Wordle solver: feedback encoding, the engine, and the API."""

from __future__ import annotations

import numpy as np
from fastapi.testclient import TestClient

from solver_api.main import app
from solver_api.solver.engine import get_engine
from solver_api.solver.patterns import (
    GREEN,
    GREY,
    YELLOW,
    feedback_code,
    pattern_to_string,
    string_to_pattern,
)


def code_from_tiles(tiles: list[int]) -> int:
    return sum(t * (3**i) for i, t in enumerate(tiles))


def test_feedback_basic_colours():
    # CRANE vs CRANE -> all green
    assert pattern_to_string(feedback_code("crane", "crane")) == "GGGGG"
    # Totally disjoint letters -> all grey
    assert pattern_to_string(feedback_code("fghij", "abcde")) == "BBBBB"


def test_feedback_duplicate_letters():
    # Guess SPEED vs answer ERASE (E,R,A,S,E):
    #   S -> yellow (S is in ERASE, wrong spot)
    #   P -> grey
    #   E -> yellow (matches one of the two E's)
    #   E -> yellow (matches the other E)
    #   D -> grey
    assert pattern_to_string(feedback_code("speed", "erase")) == "YBYYB"

    # Guess EERIE vs answer THERE (T,H,E,R,E):
    #   E -> yellow (an E exists elsewhere)
    #   E -> grey   (only two E's in THERE; one is green below, one used above)
    #   R -> yellow (R is in THERE, wrong spot)
    #   I -> grey
    #   E -> green  (matches THERE's final E)
    assert pattern_to_string(feedback_code("eerie", "there")) == "YBYBG"


def test_pattern_string_roundtrip():
    for code in (0, 1, 2, 100, 242):
        assert string_to_pattern(pattern_to_string(code)) == code
    # Flexible parsing: letter and numeric notations are equivalent.
    assert string_to_pattern("GYBBB") == string_to_pattern("21000")
    assert string_to_pattern("ggggg") == 242


def test_vectorised_matrix_matches_reference():
    engine = get_engine()
    rng = np.random.default_rng(0)
    for _ in range(500):
        g = int(rng.integers(0, len(engine.guesses)))
        a = int(rng.integers(0, len(engine.answers)))
        assert int(engine.matrix[g, a]) == feedback_code(
            engine.guesses[g], engine.answers[a]
        )


def test_optimal_opener_is_soare():
    engine = get_engine()
    best = engine.best_first_guess()
    assert best.word == "soare"
    assert 5.8 < best.entropy < 6.0


def test_filtering_narrows_candidates():
    engine = get_engine()
    # soare vs abide -> BBYBG
    from solver_api.solver.engine import Constraint

    code = feedback_code("soare", "abide")
    cand = engine.filter_candidates([Constraint("soare", code)])
    words = engine.candidate_words(cand)
    assert "abide" in words
    assert 0 < len(words) < 2315


# ----------------------------------------------------------------- API tests

client = TestClient(app)


def test_health():
    # Served at both paths; /api/health is what the frontend uses (single
    # "/api/*" route covers it on serverless).
    for path in ("/health", "/api/health"):
        r = client.get(path)
        assert r.status_code == 200, path
        body = r.json()
        assert body["status"] == "ok"
        assert body["answers"] == 2315
        assert body["guesses"] == 12972


def test_solve_endpoint():
    r = client.post("/api/solve/next", json={"guesses": []})
    assert r.status_code == 200
    assert r.json()["recommendation"]["word"] == "soare"

    r = client.post(
        "/api/solve/next",
        json={"guesses": [{"guess": "soare", "pattern": "BBYBG"}]},
    )
    body = r.json()
    assert body["candidates_remaining"] > 0
    assert body["recommendation"]["word"]


def test_solve_detects_solved():
    r = client.post(
        "/api/solve/next",
        json={"guesses": [{"guess": "crane", "pattern": "GGGGG"}]},
    )
    assert r.json()["solved"] is True


def test_invalid_word_returns_400():
    r = client.post(
        "/api/solve/next",
        json={"guesses": [{"guess": "zzzzz", "pattern": "BBBBB"}]},
    )
    assert r.status_code == 400


def test_explain_and_filter():
    payload = {"guesses": [{"guess": "soare", "pattern": "BBYBG"}]}
    e = client.post("/api/explain", json=payload).json()
    assert e["word"] and e["entropy"] >= 0 and e["explanation"]

    f = client.post("/api/filter", json=payload).json()
    assert f["count"] > 0 and "abide" in f["candidates"]


def test_benchmark():
    r = client.post("/api/benchmark", json={"sample_size": 10, "seed": 1})
    body = r.json()
    assert body["games_played"] == 10
    assert 0 <= body["win_rate"] <= 1
    assert body["first_guess"] == "soare"


def test_practice_game_flow():
    # New game with a fixed seed -> deterministic answer.
    new = client.post("/api/practice/new", json={"seed": 1}).json()
    token = new["token"]
    assert new["max_guesses"] == 6 and new["word_length"] == 5

    answer = client.post("/api/practice/reveal", json={"token": token}).json()["answer"]
    assert len(answer) == 5 and answer.isalpha()
    # The token must not leak the answer in plaintext.
    assert answer.lower() not in token.lower()

    # A valid guess returns feedback that matches the scalar reference.
    g = client.post(
        "/api/practice/guess", json={"token": token, "guess": "crane"}
    ).json()
    assert g["valid"] is True and len(g["pattern"]) == 5
    assert g["pattern"] == pattern_to_string(feedback_code("crane", answer.lower()))

    # Guessing the answer wins.
    won = client.post(
        "/api/practice/guess", json={"token": token, "guess": answer.lower()}
    ).json()
    assert won["solved"] is True and won["pattern"] == "GGGGG"


def test_full_list_fallback_when_curated_exhausted():
    # These clues (from a real game whose answer was PSHAW) have no match in the
    # curated 2,315-answer list, so the solver must fall back to the full list.
    payload = {
        "guesses": [
            {"guess": "adieu", "pattern": "YBBBB"},
            {"guess": "thank", "pattern": "BYYBB"},
            {"guess": "harsh", "pattern": "YYBYB"},
        ]
    }
    r = client.post("/api/solve/next", json=payload).json()
    assert r["expanded_search"] is True
    assert r["candidates_remaining"] > 0
    assert "pshaw" in r["candidates"]
    assert r["recommendation"]["word"]

    # explain and filter fall back too (instead of raising a contradiction).
    e = client.post("/api/explain", json=payload).json()
    assert e["expanded_search"] is True and e["candidates_before"] > 0

    f = client.post("/api/filter", json=payload).json()
    assert f["expanded_search"] is True and "pshaw" in f["candidates"]


def test_genuine_contradiction_still_reports_empty():
    # Impossible even in the full list: position 0 is claimed green as both S and
    # C, so no word (curated or otherwise) can satisfy both clues.
    payload = {
        "guesses": [
            {"guess": "slate", "pattern": "GBBBB"},
            {"guess": "crane", "pattern": "GBBBB"},
        ]
    }
    r = client.post("/api/solve/next", json=payload).json()
    assert r["candidates_remaining"] == 0
    assert r["recommendation"] is None
    assert r["expanded_search"] is False


def test_practice_rejects_non_words_and_bad_tokens():
    token = client.post("/api/practice/new", json={"seed": 2}).json()["token"]
    invalid = client.post(
        "/api/practice/guess", json={"token": token, "guess": "zzzzz"}
    ).json()
    assert invalid["valid"] is False and invalid["pattern"] is None

    bad = client.post("/api/practice/reveal", json={"token": "!!!not-a-token"})
    assert bad.status_code == 400
