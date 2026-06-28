"use client";

import * as React from "react";
import { motion } from "framer-motion";

import { Tile } from "./tile";
import type { Row } from "@/hooks/use-solver";

interface GuessRowProps {
  row: Row;
  isActive: boolean;
  shake?: boolean;
  onCycle: (col: number) => void;
}

export function GuessRow({ row, isActive, shake, onCycle }: GuessRowProps) {
  return (
    <motion.div
      className="flex justify-center gap-1.5"
      animate={shake ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }}
      transition={{ duration: 0.4 }}
    >
      {row.letters.map((letter, col) => (
        <Tile
          key={col}
          letter={letter}
          state={row.tiles[col]}
          filled={letter !== ""}
          interactive={isActive && letter !== ""}
          onClick={() => onCycle(col)}
        />
      ))}
    </motion.div>
  );
}
