"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { RotateCcw, Undo2, AlertTriangle, Info } from "lucide-react";

import { Board } from "./board";
import { Keyboard } from "./keyboard";
import { Legend } from "./legend";
import { RecommendationCard } from "./recommendation-card";
import { CandidatesCard } from "./candidates-card";
import { ExplanationCard } from "./explanation-card";
import { useSolver } from "@/hooks/use-solver";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function Solver() {
  const s = useSolver();

  // Physical keyboard support for the active row.
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      // Cmd/Ctrl+Z takes back the last submitted guess.
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        if (s.canUndo) {
          e.preventDefault();
          s.undo();
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Enter") {
        if (s.canSubmit) s.submitRow();
      } else if (e.key === "Backspace") {
        s.deleteLetter();
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        s.typeLetter(e.key);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [s]);

  const gameOver = s.status !== "playing";
  const canEdit = s.activeRowIndex >= 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(320px,420px)_1fr] lg:items-start">
      {/* Left: board + input */}
      <div className="flex flex-col items-center gap-5">
        <Board
          rows={s.rows}
          activeRowIndex={s.activeRowIndex}
          onCycle={s.cycleTile}
        />

        <Legend />

        <p className="max-w-sm text-center text-xs text-muted-foreground">
          Type your guess (or use a suggestion), tap each tile to match the colour
          Wordle showed you, then press{" "}
          <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px]">
            Enter
          </kbd>
          .
        </p>

        <Keyboard
          onKey={s.typeLetter}
          onEnter={s.submitRow}
          onDelete={s.deleteLetter}
          canSubmit={s.canSubmit}
          disabled={!canEdit}
        />

        <div className="flex w-full max-w-md flex-col gap-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border bg-card px-4 py-2.5">
            <div className="flex items-center gap-4">
              <OptionSwitch
                label="Hard mode"
                checked={s.options.hardMode}
                onChange={(v) => s.setOptions({ hardMode: v })}
                hint="Only suggest words that are still valid solutions."
              />
              <OptionSwitch
                label="Answers only"
                checked={s.options.answersOnly}
                onChange={(v) => s.setOptions({ answersOnly: v })}
                hint="Restrict suggestions to the official answer list (no probe words)."
              />
            </div>
            <div className="flex items-center gap-1.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={s.undo}
                    disabled={!s.canUndo}
                    aria-label="Undo last guess"
                    className="gap-1.5"
                  >
                    <Undo2 className="size-4" />
                    <span className="hidden sm:inline">Undo</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Take back the last guess (⌘/Ctrl+Z)</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={s.reset}
                    aria-label="Reset game"
                    className="gap-1.5"
                  >
                    <RotateCcw className="size-4" />
                    <span className="hidden sm:inline">Reset</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Start a new game</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>
      </div>

      {/* Right: results */}
      <div className="flex flex-col gap-4">
        <AnimatePresence>
          {s.error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
            >
              <Card className="border-destructive/40 bg-destructive/5">
                <CardContent className="flex items-center justify-between gap-3 py-4">
                  <div className="flex items-center gap-2 text-sm text-destructive">
                    <AlertTriangle className="size-4 shrink-0" />
                    {s.error}
                  </div>
                  <Button variant="outline" size="sm" onClick={s.retry}>
                    Retry
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        <RecommendationCard
          solve={s.solve}
          loading={s.loadingSolve}
          status={s.status}
          canUse={canEdit}
          onUse={s.fillActiveWord}
        />

        {gameOver && s.status === "failed" && (
          <Card className="border-amber-500/40 bg-amber-500/5">
            <CardContent className="flex items-center gap-2 py-4 text-sm">
              <Info className="size-4 shrink-0 text-amber-500" />
              Reached the 6-guess limit. Reset to try another puzzle.
            </CardContent>
          </Card>
        )}

        <ExplanationCard
          explain={s.explain}
          loading={s.loadingExplain}
          hidden={gameOver}
        />

        <CandidatesCard solve={s.solve} loading={s.loadingSolve} />
      </div>
    </div>
  );
}

function OptionSwitch({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <label className="flex cursor-pointer items-center gap-2">
          <Switch checked={checked} onCheckedChange={onChange} />
          <span className="text-xs font-medium">{label}</span>
        </label>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}
