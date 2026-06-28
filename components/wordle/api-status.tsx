"use client";

import * as React from "react";
import { motion } from "framer-motion";

import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type State = "checking" | "online" | "offline";

export function ApiStatus() {
  const [state, setState] = React.useState<State>("checking");
  const [info, setInfo] = React.useState<string>("Connecting to solver…");

  React.useEffect(() => {
    let active = true;
    api
      .health()
      .then((h) => {
        if (!active) return;
        setState("online");
        setInfo(`Solver online · ${h.answers.toLocaleString()} answers, ${h.guesses.toLocaleString()} guesses`);
      })
      .catch(() => {
        if (!active) return;
        setState("offline");
        setInfo("Solver API offline. Start the backend, then refresh.");
      });
    return () => {
      active = false;
    };
  }, []);

  const color =
    state === "online"
      ? "bg-emerald-500"
      : state === "offline"
        ? "bg-destructive"
        : "bg-amber-500";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex cursor-help items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs font-medium">
          <span className="relative flex size-2">
            {state === "online" && (
              <motion.span
                className="absolute inline-flex size-full rounded-full bg-emerald-500"
                animate={{ scale: [1, 2], opacity: [0.6, 0] }}
                transition={{ duration: 1.6, repeat: Infinity }}
              />
            )}
            <span className={cn("relative inline-flex size-2 rounded-full", color)} />
          </span>
          <span className="hidden sm:inline">
            {state === "online" ? "Online" : state === "offline" ? "Offline" : "…"}
          </span>
        </div>
      </TooltipTrigger>
      <TooltipContent>{info}</TooltipContent>
    </Tooltip>
  );
}
