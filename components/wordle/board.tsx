"use client";

import * as React from "react";

import { GuessRow } from "./guess-row";
import { MAX_ROWS, WORD_LEN, type Row } from "@/hooks/use-solver";

interface BoardProps {
  rows: Row[];
  activeRowIndex: number;
  onCycle: (col: number) => void;
}

function placeholderRow(): Row {
  return {
    letters: Array(WORD_LEN).fill(""),
    tiles: Array(WORD_LEN).fill(0),
    locked: false,
  };
}

export function Board({ rows, activeRowIndex, onCycle }: BoardProps) {
  // Pad up to MAX_ROWS with empty placeholder rows for a stable layout.
  const padded: Row[] = [
    ...rows,
    ...Array.from({ length: Math.max(0, MAX_ROWS - rows.length) }, placeholderRow),
  ];

  return (
    <div className="flex flex-col gap-1.5">
      {padded.map((row, i) => (
        <GuessRow
          key={i}
          row={row}
          isActive={i === activeRowIndex}
          onCycle={onCycle}
        />
      ))}
    </div>
  );
}
