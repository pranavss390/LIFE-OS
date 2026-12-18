"use client";

import { Pause, Play, RotateCcw, SkipForward, Timer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Ring } from "@/components/ui/Ring";
import { Segmented } from "@/components/ui/Segmented";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { chime } from "@/lib/audio";
import { setPomoStatus } from "@/lib/pomoState";
import { cn, dayKey, formatClock } from "@/lib/utils";

type Mode = "focus" | "short" | "long";
const DEFAULTS: Record<Mode, number> = { focus: 25, short: 5, long: 15 };
const LABEL: Record<Mode, string> = { focus: "Deep Work", short: "Short Rest", long: "Long Rest" };

export function Pomodoro() {
  const [saved, setDurations] = useLocalStorage<Partial<Record<Mode, number>>>("pomodoro-durations", DEFAULTS);
  // Fill in any length that was never saved, so a break can't come out as NaN.
  const durations: Record<Mode, number> = {
    focus: saved.focus || DEFAULTS.focus,
    short: saved.short || DEFAULTS.short,
    long: saved.long || DEFAULTS.long,
  };
  const [log, setLog] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const [mode, setMode] = useState<Mode>("focus");
  const [remaining, setRemaining] = useState(durations.focus * 60);
  const [running, setRunning] = useState(false);
  const endsAt = useRef<number | null>(null);
  const today = dayKey();
  const completedToday = log[today] ?? 0;

  const total = durations[mode] * 60;

  // Reset when mode or durations change (and not running)
  useEffect(() => {
    if (!running) setRemaining(durations[mode] * 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, durations.focus, durations.short, durations.long]);

  useEffect(() => {
    if (!running) return;
    endsAt.current = Date.now() + remaining * 1000;
    const id = setInterval(() => {
      const left = Math.max(0, Math.round((endsAt.current! - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        clearInterval(id);
        setRunning(false);
        try {
          chime();
        } catch {}
        if (mode === "focus") {
          const n = completedToday + 1;
          setLog((l) => ({ ...l, [today]: (l[today] ?? 0) + 1 }));
          setMode(n % 4 === 0 ? "long" : "short");
        } else {
          setMode("focus");
        }
      }
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  useEffect(() => {
    document.title = running ? `${formatClock(remaining)} · ${LABEL[mode]}` : "Studies · Sepra OS";
  }, [remaining, running, mode]);

  useEffect(() => {
    setPomoStatus(!running ? "idle" : mode === "focus" ? "focus" : "break");
  }, [running, mode]);
  useEffect(() => () => setPomoStatus("idle"), []);

  const progress = 1 - remaining / total;

  return (
    <Panel title="Pomodoro" eyebrow="Study timer" icon={Timer} tone="green" delay={0.05}>
      <div className="flex flex-col items-center">
        <Segmented
          value={mode}
          onChange={(m) => {
            setRunning(false);
            setMode(m);
          }}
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
            onClick={() => {
              setRunning(false);
              setRemaining(total);
            }}
          >
            <RotateCcw size={16} />
          </button>
          <button className="btn-gold w-28" onClick={() => setRunning((r) => !r)}>
            {running ? <Pause size={15} /> : <Play size={15} />}
            {running ? "Pause" : "Begin"}
          </button>
          <button
            className="icon-btn"
            aria-label="Skip"
            onClick={() => {
              setRunning(false);
              setMode(mode === "focus" ? "short" : "focus");
            }}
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

        <div className="mt-5 grid w-full grid-cols-3 gap-2 border-t border-parchment/[0.08] pt-4">
          {(Object.keys(LABEL) as Mode[]).map((m) => (
            <label key={m} className="text-center">
              <span className="block text-[10px] font-mono uppercase tracking-[0.06em] text-parchment-muted">{m}</span>
              <input
                type="number"
                min={1}
                max={120}
                className="input mt-1 py-1 text-center tabular"
                value={durations[m]}
                onChange={(e) => setDurations({ ...durations, [m]: Math.max(1, Number(e.target.value) || 1) })}
              />
            </label>
          ))}
        </div>
      </div>
    </Panel>
  );
}
