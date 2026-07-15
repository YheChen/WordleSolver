"use client";

import { Grid3x3, Sparkles, Gauge, Gamepad2 } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiStatus } from "./api-status";

export function Header() {
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm sm:size-10">
          <Grid3x3 className="size-5" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold leading-tight sm:text-xl">
            Wordle<span className="hidden sm:inline"> Solver</span>
          </h1>
          <p className="hidden text-xs text-muted-foreground sm:block">
            Entropy-optimal guesses, explained
          </p>
        </div>
      </div>

      {/* Solver/Benchmark switch lives here (right side) so it doesn't take a
          full vertical row above the board. ApiStatus is hidden on mobile to
          keep the row from overflowing. */}
      <div className="flex shrink-0 items-center gap-2">
        <TabsList className="h-9">
          <TabsTrigger
            value="solver"
            aria-label="Solver"
            className="px-2.5 text-xs sm:px-3 sm:text-sm"
          >
            <Sparkles />
            <span className="hidden sm:inline">Solver</span>
          </TabsTrigger>
          <TabsTrigger
            value="benchmark"
            aria-label="Benchmark"
            className="px-2.5 text-xs sm:px-3 sm:text-sm"
          >
            <Gauge />
            <span className="hidden sm:inline">Benchmark</span>
          </TabsTrigger>
          <TabsTrigger
            value="practice"
            aria-label="Practice"
            className="px-2.5 text-xs sm:px-3 sm:text-sm"
          >
            <Gamepad2 />
            <span className="hidden sm:inline">Practice</span>
          </TabsTrigger>
        </TabsList>
        <div className="hidden sm:block">
          <ApiStatus />
        </div>
        <ThemeToggle />
      </div>
    </header>
  );
}
