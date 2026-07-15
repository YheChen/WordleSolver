"use client";

import * as React from "react";

import {
  ApiError,
  api,
  patternToTiles,
  tilesToPattern,
  type GuessScore,
  type TileState,
} from "@/lib/api";

export const MAX_GUESSES = 6;
export const WORD_LEN = 5;

export type PracticeStatus = "playing" | "won" | "lost";

export interface PracticeRow {
  letters: string[];
  states: TileState[];
}

export function usePractice() {
  const [token, setToken] = React.useState<string | null>(null);
  const [rows, setRows] = React.useState<PracticeRow[]>([]);
  const [current, setCurrent] = React.useState("");
  const [status, setStatus] = React.useState<PracticeStatus>("playing");
  const [answer, setAnswer] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [invalid, setInvalid] = React.useState(false);
  const [hint, setHint] = React.useState<GuessScore | null>(null);
  const [hintLoading, setHintLoading] = React.useState(false);

  const newGame = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    setRows([]);
    setCurrent("");
    setStatus("playing");
    setAnswer(null);
    setHint(null);
    try {
      const res = await api.practiceNew();
      setToken(res.token);
    } catch (e) {
      setToken(null);
      setError(e instanceof ApiError ? e.message : "Could not start a game.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Start a game on mount.
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    newGame();
  }, [newGame]);

  // Best-known colour per letter (green > yellow > grey) for the keyboard.
  const letterStates = React.useMemo(() => {
    const m: Record<string, TileState> = {};
    for (const row of rows) {
      row.letters.forEach((ch, i) => {
        const st = row.states[i];
        const prev = m[ch];
        if (prev === undefined || st > prev) m[ch] = st;
      });
    }
    return m;
  }, [rows]);

  const typeLetter = React.useCallback(
    (ch: string) => {
      if (status !== "playing") return;
      const c = ch.toLowerCase();
      if (!/^[a-z]$/.test(c)) return;
      setCurrent((prev) => (prev.length >= WORD_LEN ? prev : prev + c));
    },
    [status]
  );

  const deleteLetter = React.useCallback(() => {
    if (status !== "playing") return;
    setCurrent((prev) => prev.slice(0, -1));
  }, [status]);

  const submit = React.useCallback(async () => {
    if (status !== "playing" || submitting || current.length !== WORD_LEN) return;
    const tok = token;
    if (!tok) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.practiceGuess(tok, current);
      if (!res.valid) {
        setInvalid(true);
        window.setTimeout(() => setInvalid(false), 600);
        return;
      }
      const row: PracticeRow = {
        letters: current.split(""),
        states: patternToTiles(res.pattern ?? ""),
      };
      const nextRows = [...rows, row];
      setRows(nextRows);
      setCurrent("");
      setHint(null);
      if (res.solved) {
        setStatus("won");
        setAnswer(current.toUpperCase());
      } else if (nextRows.length >= MAX_GUESSES) {
        setStatus("lost");
        try {
          const r = await api.practiceReveal(tok);
          setAnswer(r.answer);
        } catch {
          /* answer stays hidden if reveal fails */
        }
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }, [status, submitting, current, rows, token]);

  const requestHint = React.useCallback(async () => {
    if (status !== "playing" || hintLoading) return;
    setHintLoading(true);
    try {
      const constraints = rows.map((r) => ({
        guess: r.letters.join(""),
        pattern: tilesToPattern(r.states),
      }));
      const res = await api.solveNext(constraints, { top_n: 1 });
      if (res.recommendation) setHint(res.recommendation);
    } catch {
      /* hints are best-effort */
    } finally {
      setHintLoading(false);
    }
  }, [status, hintLoading, rows]);

  const canSubmit =
    status === "playing" && current.length === WORD_LEN && !submitting;

  return {
    rows,
    current,
    status,
    answer,
    loading,
    submitting,
    error,
    invalid,
    letterStates,
    hint,
    hintLoading,
    canSubmit,
    guessesUsed: rows.length,
    typeLetter,
    deleteLetter,
    submit,
    requestHint,
    newGame,
  };
}
