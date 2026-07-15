"use client";

import * as React from "react";
import { Delete, CornerDownLeft } from "lucide-react";

import { cn } from "@/lib/utils";
import type { TileState } from "@/lib/api";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

// Colour a key by the best-known feedback for that letter (used in Practice).
const STATE_KEY_CLASS: Record<TileState, string> = {
  0: "bg-tile-absent text-tile-foreground hover:bg-tile-absent/90",
  1: "bg-tile-present text-tile-foreground hover:bg-tile-present/90",
  2: "bg-tile-correct text-tile-foreground hover:bg-tile-correct/90",
};

interface KeyboardProps {
  onKey: (ch: string) => void;
  onEnter: () => void;
  onDelete: () => void;
  canSubmit: boolean;
  disabled?: boolean;
  /** Optional per-letter colour states (Practice mode). */
  letterStates?: Record<string, TileState>;
}

export function Keyboard({
  onKey,
  onEnter,
  onDelete,
  canSubmit,
  disabled,
  letterStates,
}: KeyboardProps) {
  const keyClass =
    "flex h-12 items-center justify-center rounded-md bg-secondary text-secondary-foreground font-semibold uppercase select-none transition-all active:scale-95 hover:bg-secondary/70 disabled:opacity-40 disabled:pointer-events-none cursor-pointer";

  return (
    <div className="flex w-full max-w-md flex-col gap-1.5">
      {ROWS.map((row, i) => (
        <div key={i} className="flex justify-center gap-1.5">
          {i === 2 && (
            <button
              type="button"
              disabled={disabled || !canSubmit}
              onClick={onEnter}
              aria-label="Submit guess"
              className={cn(keyClass, "flex-[1.6] gap-1 text-xs px-1", canSubmit && "bg-primary text-primary-foreground hover:bg-primary/90")}
            >
              <CornerDownLeft className="size-4" /> Enter
            </button>
          )}
          {row.split("").map((ch) => {
            const st = letterStates?.[ch];
            return (
              <button
                key={ch}
                type="button"
                disabled={disabled}
                onClick={() => onKey(ch)}
                className={cn(
                  keyClass,
                  "flex-1 text-sm",
                  st !== undefined && STATE_KEY_CLASS[st]
                )}
              >
                {ch}
              </button>
            );
          })}
          {i === 2 && (
            <button
              type="button"
              disabled={disabled}
              onClick={onDelete}
              aria-label="Delete letter"
              className={cn(keyClass, "flex-[1.6]")}
            >
              <Delete className="size-4" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
