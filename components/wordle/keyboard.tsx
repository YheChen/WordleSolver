"use client";

import * as React from "react";
import { Delete, CornerDownLeft } from "lucide-react";

import { cn } from "@/lib/utils";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

interface KeyboardProps {
  onKey: (ch: string) => void;
  onEnter: () => void;
  onDelete: () => void;
  canSubmit: boolean;
  disabled?: boolean;
}

export function Keyboard({ onKey, onEnter, onDelete, canSubmit, disabled }: KeyboardProps) {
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
          {row.split("").map((ch) => (
            <button
              key={ch}
              type="button"
              disabled={disabled}
              onClick={() => onKey(ch)}
              className={cn(keyClass, "flex-1 text-sm")}
            >
              {ch}
            </button>
          ))}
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
