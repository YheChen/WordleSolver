"use client";

import { Grid3x3 } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { ApiStatus } from "./api-status";

export function Header() {
  return (
    <header className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <Grid3x3 className="size-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold leading-tight sm:text-xl">
            Wordle Solver
          </h1>
          <p className="text-xs text-muted-foreground">
            Entropy-optimal guesses, explained
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <ApiStatus />
        <ThemeToggle />
      </div>
    </header>
  );
}
