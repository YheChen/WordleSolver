"use client";

import * as React from "react";
import { motion } from "framer-motion";

import { cn } from "@/lib/utils";
import type { TileState } from "@/lib/api";

interface TileProps {
  letter: string;
  state: TileState;
  filled: boolean;
  interactive: boolean;
  onClick?: () => void;
}

const STATE_CLASSES: Record<TileState, string> = {
  0: "bg-tile-absent text-tile-foreground border-tile-absent",
  1: "bg-tile-present text-tile-foreground border-tile-present",
  2: "bg-tile-correct text-tile-foreground border-tile-correct",
};

export function Tile({
  letter,
  state,
  filled,
  interactive,
  onClick,
}: TileProps) {
  return (
    <motion.button
      type="button"
      disabled={!interactive}
      onClick={onClick}
      aria-label={
        filled
          ? `Letter ${letter.toUpperCase()}, ${["absent", "present", "correct"][state]}`
          : "empty tile"
      }
      initial={false}
      whileTap={interactive ? { scale: 0.9 } : undefined}
      className={cn(
        "relative flex size-13 select-none items-center justify-center rounded-md border-2 text-2xl font-bold uppercase transition-colors sm:size-14",
        "tabular-nums",
        filled
          ? STATE_CLASSES[state]
          : "border-tile-empty-border bg-tile-empty text-foreground",
        interactive && "cursor-pointer hover:brightness-105",
        !interactive && "cursor-default"
      )}
    >
      <motion.span
        key={`${letter}-${filled}`}
        initial={filled ? { scale: 0.6, opacity: 0 } : false}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 24 }}
      >
        {letter}
      </motion.span>
    </motion.button>
  );
}
