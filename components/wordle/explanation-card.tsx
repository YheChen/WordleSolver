"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { BrainCircuit } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ExplainResponse, TileState } from "@/lib/api";

interface Props {
  explain: ExplainResponse | null;
  loading: boolean;
  hidden?: boolean;
}

/** Render text containing **bold** and `code` spans. */
function RichText({ text }: { text: string }) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.startsWith("**") && tok.endsWith("**"))
          return (
            <strong key={i} className="font-semibold text-foreground">
              {tok.slice(2, -2)}
            </strong>
          );
        if (tok.startsWith("`") && tok.endsWith("`"))
          return (
            <code
              key={i}
              className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]"
            >
              {tok.slice(1, -1)}
            </code>
          );
        return <React.Fragment key={i}>{tok}</React.Fragment>;
      })}
    </>
  );
}

const TILE_BG: Record<TileState, string> = {
  0: "bg-tile-absent",
  1: "bg-tile-present",
  2: "bg-tile-correct",
};

function PatternMini({ pattern }: { pattern: string }) {
  return (
    <div className="flex gap-0.5">
      {pattern.split("").map((c, i) => {
        const state = (c === "G" ? 2 : c === "Y" ? 1 : 0) as TileState;
        return <span key={i} className={cn("size-3 rounded-[3px]", TILE_BG[state])} />;
      })}
    </div>
  );
}

export function ExplanationCard({ explain, loading, hidden }: Props) {
  if (hidden) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BrainCircuit className="size-4 text-primary" />
          Why this guess?
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {loading && !explain ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ) : explain ? (
          <motion.div
            key={explain.word}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col gap-4"
          >
            <p className="text-sm leading-relaxed text-muted-foreground">
              <RichText text={explain.explanation} />
            </p>

            {explain.candidates_before > 1 && (
              <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3 text-xs">
                <BitsMeter
                  before={explain.total_bits_before}
                  after={explain.bits_after}
                />
              </div>
            )}

            {explain.pattern_distribution.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Most likely feedback patterns
                </p>
                <ul className="flex flex-col gap-1">
                  {explain.pattern_distribution.slice(0, 5).map((b) => (
                    <li
                      key={b.pattern_code}
                      className="flex items-center gap-2 text-xs"
                    >
                      <PatternMini pattern={b.pattern} />
                      <div className="relative h-5 flex-1 overflow-hidden rounded bg-muted">
                        <motion.div
                          className="absolute inset-y-0 left-0 rounded bg-primary/25"
                          initial={{ width: 0 }}
                          animate={{ width: `${b.probability * 100}%` }}
                          transition={{ duration: 0.5 }}
                        />
                        <span className="absolute inset-y-0 left-2 flex items-center font-mono tabular-nums text-muted-foreground">
                          {(b.probability * 100).toFixed(1)}%
                        </span>
                      </div>
                      <span className="w-10 text-right font-mono tabular-nums text-muted-foreground">
                        {b.count}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </motion.div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Enter feedback to see why a guess is recommended.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function BitsMeter({ before, after }: { before: number; after: number }) {
  const gained = Math.max(before - after, 0);
  return (
    <div className="flex w-full items-center gap-2">
      <span className="tabular-nums text-muted-foreground">
        {before.toFixed(2)} bits
      </span>
      <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-muted">
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full bg-primary"
          initial={{ width: "100%" }}
          animate={{ width: `${before > 0 ? (after / before) * 100 : 0}%` }}
          transition={{ duration: 0.6 }}
        />
      </div>
      <span className="tabular-nums text-muted-foreground">
        {after.toFixed(2)} bits
      </span>
      <span className="ml-1 rounded bg-primary/15 px-1.5 py-0.5 font-medium text-primary">
        −{gained.toFixed(2)}
      </span>
    </div>
  );
}
