/**
 * Typed client for the Wordle Solver FastAPI backend.
 *
 * By default calls are same-origin relative paths (e.g. "/api/solve/next").
 * In development, next.config.ts rewrites proxy them to the local FastAPI
 * server; in production the Vercel Python function serves them under /api.
 * Set NEXT_PUBLIC_API_URL only when the backend lives on a different origin.
 */

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "";

// ----------------------------------------------------------------- types

/** A single tile colour. 0 = absent (grey), 1 = present (yellow), 2 = correct (green). */
export type TileState = 0 | 1 | 2;

export interface GuessFeedback {
  /** 5-letter word that was played. */
  guess: string;
  /** 5-char feedback string. G/2 = green, Y/1 = yellow, B/0 = grey. */
  pattern: string;
}

export interface GuessScore {
  word: string;
  entropy: number;
  expected_remaining: number;
  is_possible_answer: boolean;
}

export interface SolveResponse {
  recommendation: GuessScore | null;
  candidates_remaining: number;
  top_guesses: GuessScore[];
  candidates: string[];
  candidates_truncated: boolean;
  solved: boolean;
  elapsed_ms: number;
  /** True when results came from the full word list (curated list exhausted). */
  expanded_search: boolean;
}

export interface FilterResponse {
  count: number;
  candidates: string[];
  truncated: boolean;
  elapsed_ms: number;
  expanded_search: boolean;
}

export interface PatternBucket {
  pattern: string;
  pattern_code: number;
  count: number;
  probability: number;
}

export interface ExplainResponse {
  word: string;
  entropy: number;
  is_possible_answer: boolean;
  candidates_before: number;
  expected_remaining: number;
  total_bits_before: number;
  bits_after: number;
  pattern_distribution: PatternBucket[];
  alternatives: GuessScore[];
  explanation: string;
  elapsed_ms: number;
  expanded_search: boolean;
}

export interface GamePath {
  answer: string;
  guesses: number;
  solved: boolean;
  path: string[];
}

export interface BenchmarkResponse {
  first_guess: string;
  hard_mode: boolean;
  games_played: number;
  wins: number;
  failures: number;
  win_rate: number;
  avg_guesses: number | null;
  max_guesses_seen: number;
  distribution: Record<string, number>;
  sample: GamePath[];
  elapsed_ms: number;
}

export interface HealthResponse {
  status: string;
  answers: number;
  guesses: number;
  version: string;
  matrix_ready: boolean;
}

export interface PracticeNewResponse {
  token: string;
  max_guesses: number;
  word_length: number;
}

export interface PracticeGuessResponse {
  valid: boolean;
  pattern: string | null;
  solved: boolean;
}

export interface PracticeRevealResponse {
  answer: string;
}

// --------------------------------------------------------------- requests

export interface SolveOptions {
  top_n?: number;
  hard_mode?: boolean;
  answers_only?: boolean;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError(
      `Could not reach the solver API at ${API_BASE_URL}. Is the backend running?`,
      0
    );
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") detail = data.detail;
      else if (Array.isArray(data?.detail) && data.detail[0]?.msg)
        detail = data.detail[0].msg;
    } catch {
      /* ignore parse errors */
    }
    throw new ApiError(detail, res.status);
  }

  return (await res.json()) as T;
}

// ----------------------------------------------------------------- api

export const api = {
  health: (signal?: AbortSignal) => request<HealthResponse>("/api/health", undefined, signal),

  solveNext: (guesses: GuessFeedback[], opts: SolveOptions = {}, signal?: AbortSignal) =>
    request<SolveResponse>("/api/solve/next", { guesses, ...opts }, signal),

  filter: (guesses: GuessFeedback[], signal?: AbortSignal) =>
    request<FilterResponse>("/api/filter", { guesses }, signal),

  explain: (
    guesses: GuessFeedback[],
    candidate_guess?: string,
    opts: SolveOptions = {},
    signal?: AbortSignal
  ) =>
    request<ExplainResponse>(
      "/api/explain",
      { guesses, candidate_guess, hard_mode: opts.hard_mode, answers_only: opts.answers_only },
      signal
    ),

  benchmark: (
    params: { sample_size?: number; first_guess?: string; hard_mode?: boolean; seed?: number },
    signal?: AbortSignal
  ) => request<BenchmarkResponse>("/api/benchmark", params, signal),

  practiceNew: (seed?: number, signal?: AbortSignal) =>
    request<PracticeNewResponse>("/api/practice/new", { seed }, signal),

  practiceGuess: (token: string, guess: string, signal?: AbortSignal) =>
    request<PracticeGuessResponse>("/api/practice/guess", { token, guess }, signal),

  practiceReveal: (token: string, signal?: AbortSignal) =>
    request<PracticeRevealResponse>("/api/practice/reveal", { token }, signal),
};

// ------------------------------------------------------------- pattern utils

/** Convert an array of tile states into the backend's pattern string. */
export function tilesToPattern(tiles: TileState[]): string {
  return tiles.map((t) => "BYG"[t]).join("");
}

/** Parse a feedback string (e.g. "GYBBB") into tile states. */
export function patternToTiles(pattern: string): TileState[] {
  return pattern
    .toUpperCase()
    .split("")
    .map((c) => (c === "G" ? 2 : c === "Y" ? 1 : 0));
}

export const TILE_LABELS: Record<TileState, string> = {
  0: "absent",
  1: "present",
  2: "correct",
};
