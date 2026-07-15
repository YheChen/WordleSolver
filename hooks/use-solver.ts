"use client";

import * as React from "react";

import {
  ApiError,
  api,
  tilesToPattern,
  type ExplainResponse,
  type GuessFeedback,
  type SolveResponse,
  type TileState,
} from "@/lib/api";

export const MAX_ROWS = 6;
export const WORD_LEN = 5;

export type GameStatus = "playing" | "solved" | "failed" | "contradiction";

export interface Row {
  letters: string[]; // length 5, "" when empty
  tiles: TileState[]; // length 5
  locked: boolean;
}

export interface SolverOptions {
  hardMode: boolean;
  answersOnly: boolean;
}

function emptyRow(): Row {
  return {
    letters: Array(WORD_LEN).fill(""),
    tiles: Array(WORD_LEN).fill(0) as TileState[],
    locked: false,
  };
}

function rowWord(row: Row): string {
  return row.letters.join("");
}

export function useSolver() {
  const [rows, setRows] = React.useState<Row[]>([emptyRow()]);
  const [options, setOptionsState] = React.useState<SolverOptions>({
    hardMode: false,
    answersOnly: false,
  });
  const [solve, setSolve] = React.useState<SolveResponse | null>(null);
  const [explain, setExplain] = React.useState<ExplainResponse | null>(null);
  const [loadingSolve, setLoadingSolve] = React.useState(true);
  const [loadingExplain, setLoadingExplain] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<GameStatus>("playing");

  const solveAbort = React.useRef<AbortController | null>(null);
  const explainAbort = React.useRef<AbortController | null>(null);

  const activeRowIndex = React.useMemo(() => {
    if (status !== "playing") return -1;
    const idx = rows.findIndex((r) => !r.locked);
    return idx;
  }, [rows, status]);

  /** Fetch a fresh recommendation + explanation for the given constraints. */
  const refresh = React.useCallback(
    async (constraints: GuessFeedback[], opts: SolverOptions) => {
      solveAbort.current?.abort();
      explainAbort.current?.abort();
      const sCtrl = new AbortController();
      const eCtrl = new AbortController();
      solveAbort.current = sCtrl;
      explainAbort.current = eCtrl;

      setLoadingSolve(true);
      setLoadingExplain(true);
      setError(null);

      const common = { hard_mode: opts.hardMode, answers_only: opts.answersOnly };

      // Run both calls in parallel; surface the first meaningful error.
      const solvePromise = api
        .solveNext(constraints, common, sCtrl.signal)
        .then((res) => {
          setSolve(res);
          if (res.candidates_remaining === 0) setStatus("contradiction");
          return res;
        })
        .catch((err) => {
          if (err?.name === "AbortError") return null;
          setError(err instanceof ApiError ? err.message : "Something went wrong.");
          setSolve(null);
          return null;
        })
        .finally(() => {
          if (!sCtrl.signal.aborted) setLoadingSolve(false);
        });

      api
        .explain(constraints, undefined, common, eCtrl.signal)
        .then((res) => setExplain(res))
        .catch((err) => {
          if (err?.name !== "AbortError") setExplain(null);
        })
        .finally(() => {
          if (!eCtrl.signal.aborted) setLoadingExplain(false);
        });

      return solvePromise;
    },
    []
  );

  // Fetch the opening recommendation on mount (data-fetch effect: the setState
  // happens inside the async request, synchronising React with the API).
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh([], { hardMode: false, answersOnly: false });
    return () => {
      solveAbort.current?.abort();
      explainAbort.current?.abort();
    };
  }, [refresh]);

  const constraintsFromRows = React.useCallback(
    (rs: Row[]): GuessFeedback[] =>
      rs
        .filter((r) => r.locked)
        .map((r) => ({ guess: rowWord(r), pattern: tilesToPattern(r.tiles) })),
    []
  );

  // ----------------------------------------------------------- mutations
  const typeLetter = React.useCallback(
    (ch: string) => {
      if (activeRowIndex < 0) return;
      const letter = ch.toLowerCase();
      if (!/^[a-z]$/.test(letter)) return;
      setRows((prev) => {
        const next = prev.map((r) => ({ ...r, letters: [...r.letters], tiles: [...r.tiles] }));
        const row = next[activeRowIndex];
        const slot = row.letters.findIndex((l) => l === "");
        if (slot === -1) return prev;
        row.letters[slot] = letter;
        return next;
      });
    },
    [activeRowIndex]
  );

  const deleteLetter = React.useCallback(() => {
    if (activeRowIndex < 0) return;
    setRows((prev) => {
      const next = prev.map((r) => ({ ...r, letters: [...r.letters], tiles: [...r.tiles] }));
      const row = next[activeRowIndex];
      let slot = row.letters.findIndex((l) => l === "");
      slot = slot === -1 ? WORD_LEN - 1 : slot - 1;
      if (slot < 0) return prev;
      row.letters[slot] = "";
      row.tiles[slot] = 0;
      return next;
    });
  }, [activeRowIndex]);

  const cycleTile = React.useCallback(
    (col: number) => {
      if (activeRowIndex < 0) return;
      setRows((prev) => {
        const next = prev.map((r) => ({ ...r, letters: [...r.letters], tiles: [...r.tiles] }));
        const row = next[activeRowIndex];
        if (row.letters[col] === "") return prev;
        // Cycle order: grey (0) -> green (2) -> yellow (1) -> grey.
        const NEXT: Record<number, TileState> = { 0: 2, 2: 1, 1: 0 };
        row.tiles[col] = NEXT[row.tiles[col]];
        return next;
      });
    },
    [activeRowIndex]
  );

  const fillActiveWord = React.useCallback(
    (word: string) => {
      if (activeRowIndex < 0) return;
      const w = word.toLowerCase().slice(0, WORD_LEN);
      setRows((prev) => {
        const next = prev.map((r) => ({ ...r, letters: [...r.letters], tiles: [...r.tiles] }));
        const row = next[activeRowIndex];
        row.letters = Array.from({ length: WORD_LEN }, (_, i) => w[i] ?? "");
        row.tiles = Array(WORD_LEN).fill(0) as TileState[];
        return next;
      });
    },
    [activeRowIndex]
  );

  const activeWordComplete = React.useMemo(() => {
    if (activeRowIndex < 0) return false;
    return rows[activeRowIndex].letters.every((l) => l !== "");
  }, [rows, activeRowIndex]);

  const canSubmit = activeWordComplete && status === "playing" && !loadingSolve;

  const submitRow = React.useCallback(() => {
    if (activeRowIndex < 0) return;
    const current = rows[activeRowIndex];
    if (!current.letters.every((l) => l !== "")) return;

    const solved = current.tiles.every((t) => t === 2);
    const lastAllowed = activeRowIndex >= MAX_ROWS - 1;

    setRows((prev) => {
      const next = prev.map((r, i) =>
        i === activeRowIndex ? { ...r, locked: true } : r
      );
      if (!solved && !lastAllowed) next.push(emptyRow());
      return next;
    });

    const lockedRows = rows.map((r, i) =>
      i === activeRowIndex ? { ...r, locked: true } : r
    );
    const constraints = constraintsFromRows(lockedRows);

    if (solved) {
      setStatus("solved");
      solveAbort.current?.abort();
      explainAbort.current?.abort();
      setLoadingSolve(false);
      setLoadingExplain(false);
      return;
    }
    if (lastAllowed) {
      setStatus("failed");
    }
    refresh(constraints, options);
  }, [activeRowIndex, rows, constraintsFromRows, refresh, options]);

  const setOptions = React.useCallback(
    (partial: Partial<SolverOptions>) => {
      setOptionsState((prev) => {
        const nextOpts = { ...prev, ...partial };
        if (status === "playing") {
          refresh(constraintsFromRows(rows), nextOpts);
        }
        return nextOpts;
      });
    },
    [rows, status, constraintsFromRows, refresh]
  );

  const reset = React.useCallback(() => {
    setRows([emptyRow()]);
    setStatus("playing");
    setError(null);
    refresh([], options);
  }, [refresh, options]);

  // Whether there is a submitted guess that can be taken back.
  const canUndo = React.useMemo(() => rows.some((r) => r.locked), [rows]);

  // Re-open the most recently submitted guess for editing, preserving earlier
  // guesses. Its letters and tiles are kept so a mis-entered pattern can just
  // be corrected and re-submitted.
  const undo = React.useCallback(() => {
    let last = -1;
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i].locked) {
        last = i;
        break;
      }
    }
    if (last === -1) return;

    const newRows = rows.slice(0, last + 1).map((r, i) => ({
      ...r,
      letters: [...r.letters],
      tiles: [...r.tiles],
      locked: i === last ? false : r.locked,
    }));

    setRows(newRows);
    setStatus("playing");
    setError(null);
    // Recommendation reverts to the state before that guess was submitted.
    refresh(constraintsFromRows(newRows), options);
  }, [rows, constraintsFromRows, refresh, options]);

  const retry = React.useCallback(() => {
    refresh(constraintsFromRows(rows), options);
  }, [refresh, constraintsFromRows, rows, options]);

  return {
    rows,
    activeRowIndex,
    status,
    options,
    setOptions,
    solve,
    explain,
    loadingSolve,
    loadingExplain,
    error,
    canSubmit,
    typeLetter,
    deleteLetter,
    cycleTile,
    fillActiveWord,
    submitRow,
    reset,
    retry,
    undo,
    canUndo,
  };
}
