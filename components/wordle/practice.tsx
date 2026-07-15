"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  Trophy,
  Frown,
  Lightbulb,
  RefreshCw,
  Loader2,
  AlertTriangle,
} from "lucide-react";

import { Tile } from "./tile";
import { Keyboard } from "./keyboard";
import { Legend } from "./legend";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  usePractice,
  MAX_GUESSES,
  WORD_LEN,
  type PracticeRow,
  type PracticeStatus,
} from "@/hooks/use-practice";
import type { TileState } from "@/lib/api";

export function Practice() {
  const p = usePractice();

  // Physical keyboard support (only while this tab is mounted).
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Enter") {
        if (p.canSubmit) p.submit();
      } else if (e.key === "Backspace") {
        p.deleteLetter();
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        p.typeLetter(e.key);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [p]);

  const playing = p.status === "playing";

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
      {p.error && (
        <Card className="w-full border-destructive/40 bg-destructive/5">
          <CardContent className="flex items-center gap-2 py-3 text-sm text-destructive">
            <AlertTriangle className="size-4 shrink-0" />
            {p.error}
            <Button variant="outline" size="sm" onClick={p.newGame} className="ml-auto">
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      <p className="text-center text-xs text-muted-foreground">
        Guess the hidden 5-letter word in {MAX_GUESSES} tries. Tiles reveal how
        close each letter is.
      </p>

      <PracticeBoard
        rows={p.rows}
        current={p.current}
        status={p.status}
        invalid={p.invalid}
      />

      {/* Reserved line so the layout doesn't shift when the message appears. */}
      <div className="h-4 text-xs font-medium text-destructive">
        {p.invalid && (
          <motion.span
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
          >
            Not in word list
          </motion.span>
        )}
      </div>

      {playing ? (
        <>
          <Keyboard
            onKey={p.typeLetter}
            onEnter={p.submit}
            onDelete={p.deleteLetter}
            canSubmit={p.canSubmit}
            disabled={p.loading || p.submitting}
            letterStates={p.letterStates}
          />

          <div className="flex w-full max-w-md items-center justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={p.newGame}
              disabled={p.loading}
              className="gap-1.5"
            >
              <RefreshCw className="size-4" />
              New game
            </Button>

            <div className="flex min-w-0 items-center gap-2">
              {p.hint && (
                <span className="truncate text-xs text-muted-foreground">
                  Solver:{" "}
                  <span className="font-mono font-semibold uppercase text-foreground">
                    {p.hint.word}
                  </span>{" "}
                  <span className="tabular-nums">
                    ({p.hint.entropy.toFixed(2)} bits)
                  </span>
                </span>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={p.requestHint}
                disabled={p.hintLoading}
                className="gap-1.5"
              >
                {p.hintLoading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Lightbulb className="size-4" />
                )}
                Hint
              </Button>
            </div>
          </div>
        </>
      ) : (
        <ResultBanner
          status={p.status}
          guesses={p.guessesUsed}
          answer={p.answer}
          onNewGame={p.newGame}
        />
      )}

      <Legend />
    </div>
  );
}

function PracticeBoard({
  rows,
  current,
  status,
  invalid,
}: {
  rows: PracticeRow[];
  current: string;
  status: PracticeStatus;
  invalid: boolean;
}) {
  const activeIndex = rows.length;
  return (
    <div className="flex flex-col gap-1.5">
      {Array.from({ length: MAX_GUESSES }).map((_, r) => {
        const submitted = r < rows.length;
        const isActive = r === activeIndex && status === "playing";
        const letters = submitted
          ? rows[r].letters
          : isActive
            ? Array.from({ length: WORD_LEN }, (_, i) => current[i] ?? "")
            : Array(WORD_LEN).fill("");
        const states: TileState[] = submitted
          ? rows[r].states
          : (Array(WORD_LEN).fill(0) as TileState[]);
        return (
          <motion.div
            key={r}
            className="flex justify-center gap-1.5"
            animate={isActive && invalid ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }}
            transition={{ duration: 0.4 }}
          >
            {letters.map((ch, i) => (
              <Tile
                key={i}
                letter={ch}
                state={states[i]}
                filled={submitted}
                interactive={false}
              />
            ))}
          </motion.div>
        );
      })}
    </div>
  );
}

function ResultBanner({
  status,
  guesses,
  answer,
  onNewGame,
}: {
  status: PracticeStatus;
  guesses: number;
  answer: string | null;
  onNewGame: () => void;
}) {
  const won = status === "won";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className={cn(
        "flex w-full flex-col items-center gap-3 rounded-xl border p-6 text-center",
        won ? "border-primary/30 bg-primary/5" : "border-amber-500/30 bg-amber-500/5"
      )}
    >
      <motion.div
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 14 }}
      >
        {won ? (
          <Trophy className="size-9 text-primary" />
        ) : (
          <Frown className="size-9 text-amber-500" />
        )}
      </motion.div>
      <div>
        <p className="text-lg font-semibold">
          {won ? `Solved in ${guesses}/${MAX_GUESSES}! 🎉` : "Out of guesses"}
        </p>
        {answer && (
          <p className="mt-0.5 text-sm text-muted-foreground">
            The word was{" "}
            <span className="font-mono font-semibold uppercase tracking-wider text-foreground">
              {answer}
            </span>
          </p>
        )}
      </div>
      <Button onClick={onNewGame} className="gap-1.5">
        <RefreshCw className="size-4" />
        New game
      </Button>
    </motion.div>
  );
}
