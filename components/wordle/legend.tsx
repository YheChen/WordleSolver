"use client";

import { cn } from "@/lib/utils";

const ITEMS = [
  { cls: "bg-tile-correct", label: "Correct spot" },
  { cls: "bg-tile-present", label: "Wrong spot" },
  { cls: "bg-tile-absent", label: "Not in word" },
];

export function Legend() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
      {ITEMS.map((it) => (
        <span key={it.label} className="flex items-center gap-1.5">
          <span className={cn("size-3.5 rounded-[3px]", it.cls)} />
          {it.label}
        </span>
      ))}
    </div>
  );
}
