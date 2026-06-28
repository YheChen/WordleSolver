"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { ListFilter } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { SolveResponse } from "@/lib/api";

interface Props {
  solve: SolveResponse | null;
  loading: boolean;
}

export function CandidatesCard({ solve, loading }: Props) {
  const candidates = solve?.candidates ?? [];
  const total = solve?.candidates_remaining ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-base">
          <span className="flex items-center gap-2">
            <ListFilter className="size-4 text-primary" />
            Remaining candidates
          </span>
          {!loading && solve && (
            <Badge variant="secondary" className="tabular-nums">
              {total.toLocaleString()}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading && !solve ? (
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="h-8" />
            ))}
          </div>
        ) : candidates.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No candidate words remain.
          </p>
        ) : (
          <>
            <div className="max-h-72 overflow-y-auto rounded-md pr-1">
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {candidates.map((word, i) => (
                  <motion.span
                    key={word}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.15, delay: Math.min(i * 0.005, 0.4) }}
                    className="rounded-md border bg-muted/40 py-1.5 text-center font-mono text-sm uppercase tracking-wide"
                  >
                    {word}
                  </motion.span>
                ))}
              </div>
            </div>
            {solve?.candidates_truncated && (
              <p className="mt-3 text-center text-xs text-muted-foreground">
                Showing the first {candidates.length.toLocaleString()} of{" "}
                {total.toLocaleString()} candidates.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
