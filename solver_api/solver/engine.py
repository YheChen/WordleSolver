"""Entropy-based Wordle solving engine.

The engine precomputes (once, cached to disk) the full feedback table mapping
every valid *guess* against every possible *answer* to an integer pattern code.
Given the constraints accumulated so far (a list of guess/feedback pairs) it can:

* filter the answer list to the remaining candidates,
* score every guess by the expected information (Shannon entropy, in bits) it
  reveals about the answer, and
* recommend the highest-scoring guess.

All hot paths are vectorised with NumPy so a full first-move search over ~13k
guesses x ~2.3k answers completes well under a second.
"""

from __future__ import annotations

import hashlib
import logging
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .patterns import (
    ALL_GREEN,
    NUM_PATTERNS,
    build_pattern_matrix,
    feedback_code,
    pattern_to_string,
    words_to_codes,
)

logger = logging.getLogger("wordle.engine")

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"


@dataclass(frozen=True)
class Constraint:
    """A single played guess and the feedback it produced."""

    guess: str
    pattern: int  # base-3 encoded feedback code


@dataclass
class GuessScore:
    word: str
    entropy: float
    expected_remaining: float
    is_possible_answer: bool


class WordleEngine:
    def __init__(self, answers: list[str], guesses: list[str]) -> None:
        # Answers are also valid guesses; keep the union ordered with answers
        # first so answer indices align between the two spaces where possible.
        self.answers: list[str] = answers
        self.guesses: list[str] = guesses
        self.answer_index: dict[str, int] = {w: i for i, w in enumerate(answers)}
        self.guess_index: dict[str, int] = {w: i for i, w in enumerate(guesses)}

        # Membership as a boolean mask over the answer space (for tie-breaking).
        guess_set = set(guesses)
        self.answer_is_guess = np.array(
            [w in guess_set for w in answers], dtype=bool
        )
        answer_set = set(answers)
        self.guess_is_answer = np.array(
            [w in answer_set for w in guesses], dtype=bool
        )
        # Guess-list row indices of every official answer word (the pool used by
        # the "answers only" option).
        self.answer_pool_rows = np.nonzero(self.guess_is_answer)[0].astype(np.intp)

        self._answer_codes = words_to_codes(answers)
        self._guess_codes = words_to_codes(guesses)

        # (num_guesses, num_answers) uint8 table of pattern codes.
        self.matrix: np.ndarray = self._load_or_build_matrix()

        self._best_first: GuessScore | None = None

    # ------------------------------------------------------------------ build
    def _matrix_filename(self) -> str:
        digest = hashlib.sha1(
            f"{len(self.guesses)}x{len(self.answers)}".encode()
        ).hexdigest()[:10]
        # Compressed (.npz) so the committed/bundled artifact stays small (~6 MB
        # vs ~30 MB raw) for serverless deploys.
        return f"pattern_matrix_{digest}.npz"

    def _cache_dirs(self) -> list[Path]:
        # data/ holds the committed artifact (read-only on serverless hosts);
        # the system temp dir is writable for warm-instance reuse when building.
        return [DATA_DIR, Path(tempfile.gettempdir())]

    def _load_or_build_matrix(self) -> np.ndarray:
        name = self._matrix_filename()
        expected = (len(self.guesses), len(self.answers))
        for d in self._cache_dirs():
            cache = d / name
            if cache.exists():
                try:
                    mat = np.load(cache)["matrix"]
                    if mat.shape == expected:
                        logger.info("Loaded cached feedback matrix from %s", cache)
                        return mat
                except Exception:  # pragma: no cover - corrupt cache
                    logger.warning("Cached matrix at %s unreadable; ignoring", cache)

        logger.info(
            "Building feedback matrix (%d guesses x %d answers)...",
            len(self.guesses),
            len(self.answers),
        )
        t0 = time.perf_counter()
        mat = build_pattern_matrix(self._guess_codes, self._answer_codes)
        logger.info("Built feedback matrix in %.1fs", time.perf_counter() - t0)
        self._validate_matrix(mat)
        # Try to persist (first writable location wins) so later starts are fast.
        for d in self._cache_dirs():
            try:
                np.savez_compressed(d / name, matrix=mat)
                logger.info("Cached feedback matrix to %s", d / name)
                break
            except Exception:  # pragma: no cover - read-only fs
                continue
        else:  # pragma: no cover
            logger.warning("Could not write matrix cache (continuing in-memory)")
        return mat

    def _validate_matrix(self, mat: np.ndarray, samples: int = 4000) -> None:
        """Sanity-check the vectorised matrix against the scalar reference."""
        ng, na = mat.shape
        rng = np.random.default_rng(12345)
        gi = rng.integers(0, ng, size=samples)
        ai = rng.integers(0, na, size=samples)
        for g, a in zip(gi, ai):
            expected = feedback_code(self.guesses[g], self.answers[a])
            actual = int(mat[g, a])
            if expected != actual:
                raise AssertionError(
                    f"pattern mismatch for {self.guesses[g]}/{self.answers[a]}: "
                    f"vectorised={actual} ({pattern_to_string(actual)}) "
                    f"reference={expected} ({pattern_to_string(expected)})"
                )
        logger.info("Validated feedback matrix on %d random pairs", samples)

    # ------------------------------------------------------------- filtering
    def filter_candidates(self, constraints: list[Constraint]) -> np.ndarray:
        """Return answer indices consistent with every constraint."""
        mask = np.ones(len(self.answers), dtype=bool)
        for c in constraints:
            gi = self.guess_index.get(c.guess)
            if gi is not None:
                row = self.matrix[gi]  # patterns of this guess vs all answers
                mask &= row == c.pattern
            else:
                # Guess outside our pool: compute feedback on the fly.
                for ai in np.nonzero(mask)[0]:
                    if feedback_code(c.guess, self.answers[ai]) != c.pattern:
                        mask[ai] = False
        return np.nonzero(mask)[0]

    # -------------------------------------------------------------- scoring
    def _entropy_for_guesses(
        self, guess_rows: np.ndarray, cand_idx: np.ndarray
    ) -> tuple[np.ndarray, np.ndarray]:
        """Vectorised entropy + expected remaining over a candidate set.

        ``guess_rows`` is the (G, C) sub-matrix of pattern codes for the guesses
        under consideration against the C candidate answers. Returns per-guess
        ``(entropy_bits, expected_remaining_count)``.
        """
        g, c = guess_rows.shape
        # Offset each row into its own block of NUM_PATTERNS bins, then bincount
        # once over the whole flattened array -> per-row histograms.
        offsets = (np.arange(g, dtype=np.int64) * NUM_PATTERNS)[:, None]
        flat = (guess_rows.astype(np.int64) + offsets).ravel()
        counts = np.bincount(flat, minlength=g * NUM_PATTERNS).reshape(g, NUM_PATTERNS)

        probs = counts / c
        with np.errstate(divide="ignore", invalid="ignore"):
            log_terms = np.where(probs > 0, np.log2(probs), 0.0)
        entropy = -np.sum(probs * log_terms, axis=1)
        # Expected number of remaining candidates after this guess: sum p_i * n_i
        expected_remaining = np.sum(counts * counts, axis=1) / c
        return entropy, expected_remaining

    def rank_guesses(
        self,
        constraints: list[Constraint],
        cand_idx: np.ndarray,
        top_n: int = 15,
        hard_mode: bool = False,
        answers_only: bool = False,
    ) -> list[GuessScore]:
        """Rank candidate guesses by expected information gain."""
        n = len(cand_idx)
        if n == 0:
            return []
        if n == 1:
            w = self.answers[int(cand_idx[0])]
            return [GuessScore(w, 0.0, 1.0, True)]

        # Decide which guesses to evaluate as the next move.
        if hard_mode:
            # Hard mode: the next guess must itself still be a possible answer
            # (consistent with every clue so far).
            pool_rows = np.array(
                [self.guess_index[self.answers[i]] for i in cand_idx], dtype=np.intp
            )
        elif answers_only:
            # Answers only: suggest from the official answer vocabulary (no
            # obscure probe words), but a high-information answer need not itself
            # be a remaining candidate.
            pool_rows = self.answer_pool_rows
        else:
            # Default: the full guess list, including non-answer probe words.
            pool_rows = np.arange(len(self.guesses), dtype=np.intp)

        # Slice columns first (cheap). Only fancy-index rows when restricting
        # the pool (indexing with a full arange would copy the whole matrix).
        cols = self.matrix[:, cand_idx]  # (num_guesses, n)
        full_pool = pool_rows.shape[0] == self.matrix.shape[0]
        sub = cols if full_pool else cols[pool_rows]  # (G, n)
        entropy, expected_remaining = self._entropy_for_guesses(sub, cand_idx)

        # A still-possible answer has a 1/n chance of winning outright; use that
        # membership as a tie-breaker so we prefer guesses that could win now.
        is_answer = _membership_mask(pool_rows, cand_idx, self)

        # Primary sort key: entropy, then prefer possible answers.
        order = np.lexsort((-is_answer.astype(np.int8), -entropy))
        results: list[GuessScore] = []
        for k in order[:top_n]:
            results.append(
                GuessScore(
                    word=self.guesses[int(pool_rows[k])],
                    entropy=float(entropy[k]),
                    expected_remaining=float(expected_remaining[k]),
                    is_possible_answer=bool(is_answer[k]),
                )
            )
        return results

    # ----------------------------------------------------------- public API
    def best_first_guess(self) -> GuessScore:
        if self._best_first is None:
            all_idx = np.arange(len(self.answers), dtype=np.intp)
            self._best_first = self.rank_guesses([], all_idx, top_n=1)[0]
        return self._best_first

    def candidate_words(self, cand_idx: np.ndarray) -> list[str]:
        return [self.answers[int(i)] for i in cand_idx]

    def pattern_distribution(
        self, guess: str, cand_idx: np.ndarray, top: int = 6
    ) -> list[tuple[int, int]]:
        """Return the most common (pattern_code, count) buckets for a guess."""
        gi = self.guess_index.get(guess)
        if gi is not None:
            row = self.matrix[gi][cand_idx]
        else:
            row = np.array(
                [feedback_code(guess, self.answers[int(i)]) for i in cand_idx]
            )
        codes, counts = np.unique(row, return_counts=True)
        order = np.argsort(-counts)
        return [(int(codes[k]), int(counts[k])) for k in order[:top]]

    # ------------------------------------------------- full word-list search
    # The curated answer list is a static snapshot and can lag the live game
    # (e.g. NYT edits its answers), so the true answer may be a legal word that
    # is not in it. These methods search the full 12,972-word list instead.
    def filter_candidates_full(self, constraints: list[Constraint]) -> np.ndarray:
        """Return *guess-list* indices consistent with every constraint."""
        idx = np.arange(len(self.guesses), dtype=np.intp)
        for c in constraints:
            gi = self.guess_index.get(c.guess)
            gcode = (
                self._guess_codes[gi][None, :]
                if gi is not None
                else words_to_codes([c.guess])
            )
            patterns = build_pattern_matrix(gcode, self._guess_codes[idx])[0]
            idx = idx[patterns == c.pattern]
            if idx.size == 0:
                break
        return idx

    def rank_guesses_full(
        self,
        cand_idx_full: np.ndarray,
        top_n: int = 15,
        hard_mode: bool = False,
        answers_only: bool = False,
    ) -> list[GuessScore]:
        """Rank guesses when candidates come from the full word list.

        Builds the needed pattern sub-matrix on the fly (candidate sets here are
        small, since this path only runs once the curated list is exhausted).
        """
        n = int(cand_idx_full.size)
        if n == 0:
            return []
        if n == 1:
            w = self.guesses[int(cand_idx_full[0])]
            return [GuessScore(w, 0.0, 1.0, True)]

        if hard_mode:
            pool_idx = cand_idx_full
        elif answers_only:
            pool_idx = self.answer_pool_rows
        else:
            pool_idx = np.arange(len(self.guesses), dtype=np.intp)

        cand_codes = self._guess_codes[cand_idx_full]
        sub = build_pattern_matrix(self._guess_codes[pool_idx], cand_codes)
        entropy, expected_remaining = self._entropy_for_guesses(sub, cand_idx_full)

        cand_set = {int(i) for i in cand_idx_full}
        is_answer = np.array([int(i) in cand_set for i in pool_idx], dtype=bool)
        order = np.lexsort((-is_answer.astype(np.int8), -entropy))
        results: list[GuessScore] = []
        for k in order[:top_n]:
            results.append(
                GuessScore(
                    word=self.guesses[int(pool_idx[k])],
                    entropy=float(entropy[k]),
                    expected_remaining=float(expected_remaining[k]),
                    is_possible_answer=bool(is_answer[k]),
                )
            )
        return results

    def candidate_words_full(self, cand_idx_full: np.ndarray) -> list[str]:
        return [self.guesses[int(i)] for i in cand_idx_full]

    def pattern_distribution_full(
        self, guess: str, cand_idx_full: np.ndarray, top: int = 6
    ) -> list[tuple[int, int]]:
        gi = self.guess_index.get(guess)
        gcode = (
            self._guess_codes[gi][None, :]
            if gi is not None
            else words_to_codes([guess])
        )
        row = build_pattern_matrix(gcode, self._guess_codes[cand_idx_full])[0]
        vals, counts = np.unique(row, return_counts=True)
        order = np.argsort(-counts)
        return [(int(vals[k]), int(counts[k])) for k in order[:top]]


def _membership_mask(
    pool_rows: np.ndarray, cand_idx: np.ndarray, engine: "WordleEngine"
) -> np.ndarray:
    """Boolean mask: which pool guesses are still-possible answers."""
    cand_guess_rows = {
        engine.guess_index[engine.answers[int(i)]] for i in cand_idx
    }
    return np.array([int(r) in cand_guess_rows for r in pool_rows], dtype=bool)


# --------------------------------------------------------------- singleton

_ENGINE: WordleEngine | None = None


def load_words(path: Path) -> list[str]:
    with open(path, "r", encoding="ascii") as fh:
        return [line.strip() for line in fh if len(line.strip()) == 5]


def get_engine() -> WordleEngine:
    global _ENGINE
    if _ENGINE is None:
        answers = load_words(DATA_DIR / "answers.txt")
        guesses = load_words(DATA_DIR / "guesses.txt")
        # Ensure every answer is a legal guess.
        guess_set = set(guesses)
        guesses = guesses + [w for w in answers if w not in guess_set]
        _ENGINE = WordleEngine(answers, guesses)
        _ENGINE.best_first_guess()  # warm the first-move cache
    return _ENGINE
