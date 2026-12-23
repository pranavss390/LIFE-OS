"use client";

import { Pause, Play, RotateCcw, SkipForward, Timer } from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { Ring } from "@/components/ui/Ring";
import { Segmented } from "@/components/ui/Segmented";
import { cn, formatClock } from "@/lib/utils";
import { LABEL, usePomodoro } from "./PomodoroTimer";

export function Pomodoro() {
  const { mode, remaining, running, durations, completedToday, setMode, toggle, reset } = usePomodoro();
  const total = durations[mode] * 60;
  const progress = 1 - remaining / total;

  return (
    <Panel title="Timer" eyebrow="One session at a time" icon={Timer} tone="green" delay={0.05}>
      <div className="flex flex-col items-center">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: "focus", label: "Focus" },
            { value: "short", label: "Short" },
            { value: "long", label: "Long" },
          ]}
        />
        <div className="my-6">
          <Ring progress={progress} size={200} color={mode === "focus" ? "rgb(var(--c-gold))" : "rgb(var(--c-racing-500))"}>
            <p className="eyebrow">{LABEL[mode]}</p>
            <p className="font-display text-5xl tabular text-parchment">{formatClock(remaining)}</p>
          </Ring>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="icon-btn"
            aria-label="Reset"
            onClick={reset}
          >
            <RotateCcw size={16} />
          </button>
          <button className="btn-gold w-28" onClick={toggle}>
            {running ? <Pause size={15} /> : <Play size={15} />}
            {running ? "Pause" : "Begin"}
          </button>
          <button
            className="icon-btn"
            aria-label="Skip"
            onClick={() => setMode(mode === "focus" ? "short" : "focus")}
          >
            <SkipForward size={16} />
          </button>
        </div>

        <div className="mt-6 flex items-center gap-1.5" aria-label={`${completedToday} sessions today`}>
          {Array.from({ length: Math.max(8, completedToday) }).map((_, i) => (
            <span
              key={i}
              className={cn(
                "h-2 w-2 rotate-45 border",
                i < completedToday ? "border-gold bg-gold" : "border-gold/25",
                i % 4 === 3 && "mr-2",
              )}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-parchment-muted">
          {completedToday} session{completedToday === 1 ? "" : "s"} · {completedToday * durations.focus} min today
        </p>

        <p className="mt-5 w-full border-t border-parchment/[0.08] pt-3 text-center font-sans text-[13px] text-parchment-muted">
          {durations.focus} · {durations.short} · {durations.long} min.{" "}
          <a href="#studies-settings" className="-my-2 inline-block py-2 font-semibold underline-offset-4 hover:text-parchment hover:underline">
            Change lengths in Settings
          </a>
        </p>
      </div>
    </Panel>
  );
}
