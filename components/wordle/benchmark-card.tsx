"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Gauge, Play, Loader2 } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { api, ApiError, type BenchmarkResponse } from "@/lib/api";
import { cn } from "@/lib/utils";

const SAMPLE_SIZES = [25, 50, 100, 250];

export function BenchmarkCard() {
  const [sampleSize, setSampleSize] = React.useState(50);
  const [hardMode, setHardMode] = React.useState(false);
  const [firstGuess, setFirstGuess] = React.useState("");
  const [result, setResult] = React.useState<BenchmarkResponse | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.benchmark({
        sample_size: sampleSize,
        hard_mode: hardMode,
        first_guess: firstGuess.trim() || undefined,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Benchmark failed.");
    } finally {
      setLoading(false);
    }
  };

  const maxBucket = result
    ? Math.max(...Object.values(result.distribution), 1)
    : 1;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Gauge className="size-4 text-primary" />
          Solver benchmark
        </CardTitle>
        <CardDescription>
          Simulate full games over a random sample of real answers to measure the
          solver&apos;s average guess count and win rate.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Sample size
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSampleSize(s)}
                  className={cn(
                    "rounded-md border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer",
                    sampleSize === s
                      ? "border-primary bg-primary text-primary-foreground"
                      : "hover:bg-accent"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Opening word
              </span>
              <input
                value={firstGuess}
                onChange={(e) =>
                  setFirstGuess(e.target.value.replace(/[^a-zA-Z]/g, "").slice(0, 5))
                }
                placeholder="optimal"
                spellCheck={false}
                className="h-8 w-24 rounded-md border bg-background px-2 font-mono text-sm uppercase tracking-wider outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              />
            </label>
            <label className="flex items-center gap-2">
              <Switch checked={hardMode} onCheckedChange={setHardMode} />
              <span className="text-xs font-medium text-muted-foreground">
                Hard mode
              </span>
            </label>
            <Button size="sm" onClick={run} disabled={loading} className="ml-auto gap-1.5">
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Play className="size-4" />
              )}
              {loading ? "Running…" : "Run benchmark"}
            </Button>
          </div>
        </div>

        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        {result && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-4"
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Metric label="Avg guesses" value={result.avg_guesses?.toFixed(2) ?? "N/A"} />
              <Metric label="Win rate" value={`${(result.win_rate * 100).toFixed(1)}%`} />
              <Metric label="Games" value={result.games_played.toLocaleString()} />
              <Metric label="Opening" value={result.first_guess.toUpperCase()} mono />
            </div>

            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Guess distribution
              </p>
              {Object.entries(result.distribution).map(([turns, count]) => (
                <div key={turns} className="flex items-center gap-2 text-xs">
                  <span className="w-3 font-mono tabular-nums text-muted-foreground">
                    {turns}
                  </span>
                  <div className="relative h-5 flex-1 overflow-hidden rounded bg-muted">
                    <motion.div
                      className="absolute inset-y-0 left-0 rounded bg-primary/70"
                      initial={{ width: 0 }}
                      animate={{ width: `${(count / maxBucket) * 100}%` }}
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                  <span className="w-8 text-right font-mono tabular-nums text-muted-foreground">
                    {count}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {result.failures > 0 ? (
                  <Badge variant="destructive">{result.failures} unsolved (&gt;6)</Badge>
                ) : (
                  <Badge variant="secondary">All solved within 6</Badge>
                )}
              </span>
              <span className="tabular-nums">{Math.round(result.elapsed_ms)} ms</span>
            </div>
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border bg-muted/40 px-3 py-2">
      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className={cn("text-sm font-semibold tabular-nums", mono && "font-mono uppercase")}>
        {value}
      </span>
    </div>
  );
}
