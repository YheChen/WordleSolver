"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Sparkles, ArrowRight, Trophy, Target, Lightbulb, Info } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { GuessScore, SolveResponse } from "@/lib/api";
import type { GameStatus } from "@/hooks/use-solver";

interface Props {
  solve: SolveResponse | null;
  loading: boolean;
  status: GameStatus;
  canUse: boolean;
  onUse: (word: string) => void;
}

export function RecommendationCard({ solve, loading, status, canUse, onUse }: Props) {
  const rec = solve?.recommendation;
  const maxEntropy = React.useMemo(
    () => Math.max(...(solve?.top_guesses.map((g) => g.entropy) ?? [1]), 0.0001),
    [solve]
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="size-4 text-primary" />
          Optimal next guess
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {status === "solved" ? (
          <SolvedBanner />
        ) : status === "contradiction" ? (
          <ContradictionBanner />
        ) : loading && !rec ? (
          <RecommendationSkeleton />
        ) : rec ? (
          // Keyed on the word so it re-mounts and fades in on each new
          // recommendation. (A prior AnimatePresence "wait" wrapper could hang
          // on exit, freezing the headline on a stale word.)
          <motion.div
            key={rec.word}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="flex flex-col gap-4"
          >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-4xl font-bold uppercase tracking-[0.15em]">
                    {rec.word}
                  </span>
                  {rec.is_possible_answer && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge variant="secondary" className="gap-1">
                          <Target className="size-3" /> possible answer
                        </Badge>
                      </TooltipTrigger>
                      <TooltipContent>
                        This word is itself still a valid solution, so it might
                        win outright.
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
                <Button
                  size="sm"
                  disabled={!canUse}
                  onClick={() => onUse(rec.word)}
                  className="gap-1.5"
                >
                  Use it <ArrowRight className="size-4" />
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Stat
                  label="Entropy"
                  value={`${rec.entropy.toFixed(2)} bits`}
                  hint="Expected information this guess reveals. Higher is better; each bit halves the candidate pool."
                />
                <Stat
                  label="Candidates left"
                  value={solve!.candidates_remaining.toLocaleString()}
                  hint="Words still consistent with all feedback so far."
                />
                <Stat
                  label="Avg. remaining"
                  value={rec.expected_remaining.toFixed(1)}
                  hint="Expected number of candidates left after playing this guess."
                />
              </div>
          </motion.div>
        ) : (
          <p className="text-sm text-muted-foreground">No recommendation available.</p>
        )}

        {status === "playing" && solve?.expanded_search && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
            <span>
              No common Wordle answers matched, so this is searching the{" "}
              <span className="font-medium text-foreground">full word list</span>.
              The answer may be a less common word.
            </span>
          </div>
        )}

        {status === "playing" && solve && solve.top_guesses.length > 1 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Lightbulb className="size-3.5" /> Top candidates by information gain
            </div>
            <ul className="flex flex-col gap-1">
              {solve.top_guesses.slice(0, 6).map((g, i) => (
                <GuessRowItem
                  key={g.word}
                  guess={g}
                  rank={i}
                  pct={(g.entropy / maxEntropy) * 100}
                  onUse={canUse ? () => onUse(g.word) : undefined}
                />
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function GuessRowItem({
  guess,
  rank,
  pct,
  onUse,
}: {
  guess: GuessScore;
  rank: number;
  pct: number;
  onUse?: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        disabled={!onUse}
        onClick={onUse}
        className={cn(
          "group relative flex w-full items-center gap-3 overflow-hidden rounded-md border px-3 py-2 text-left transition-colors",
          onUse ? "hover:bg-accent cursor-pointer" : "cursor-default",
          rank === 0 && "border-primary/40"
        )}
      >
        <motion.div
          className="absolute inset-y-0 left-0 bg-primary/10"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
        <span className="relative z-10 w-4 text-xs font-medium text-muted-foreground">
          {rank + 1}
        </span>
        <span className="relative z-10 font-mono text-sm font-semibold uppercase tracking-wider">
          {guess.word}
        </span>
        {guess.is_possible_answer && (
          <Target className="relative z-10 size-3 text-primary" />
        )}
        <span className="relative z-10 ml-auto font-mono text-xs tabular-nums text-muted-foreground">
          {guess.entropy.toFixed(2)} bits
        </span>
      </button>
    </li>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex cursor-help flex-col gap-0.5 rounded-lg border bg-muted/40 px-3 py-2">
          <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
            {label}
          </span>
          <span className="font-mono text-sm font-semibold tabular-nums">{value}</span>
        </div>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}

function RecommendationSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-8 w-20" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    </div>
  );
}

function SolvedBanner() {
  return (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="flex flex-col items-center gap-2 rounded-xl bg-primary/10 py-6 text-center"
    >
      <motion.div
        initial={{ rotate: -20, scale: 0 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 14 }}
      >
        <Trophy className="size-10 text-primary" />
      </motion.div>
      <p className="text-lg font-semibold">Solved! 🎉</p>
      <p className="text-sm text-muted-foreground">
        Nicely done. Start a new game to solve another.
      </p>
    </motion.div>
  );
}

function ContradictionBanner() {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl bg-destructive/10 py-6 text-center">
      <p className="text-lg font-semibold text-destructive">No words remain</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        The feedback entered so far is contradictory. No dictionary word matches
        every clue. Double-check the tile colours and try again.
      </p>
    </div>
  );
}
