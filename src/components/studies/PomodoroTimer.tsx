"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useToday } from "@/hooks/useToday";
import { chime } from "@/lib/audio";
import { setTimerTitle } from "@/lib/pageTitle";
import { setPomoStatus } from "@/lib/pomoState";
import { dayKey, formatClock } from "@/lib/utils";

export type Mode = "focus" | "short" | "long";
export const POMO_DEFAULTS: Record<Mode, number> = { focus: 25, short: 5, long: 15 };
export const LABEL: Record<Mode, string> = { focus: "Deep Work", short: "Short Rest", long: "Long Rest" };

interface Pomo {
  mode: Mode;
  /** Seconds left. */
  remaining: number;
  running: boolean;
  /** Minutes. */
  durations: Record<Mode, number>;
  completedToday: number;
  setMode: (m: Mode) => void;
  toggle: () => void;
  reset: () => void;
}
const Ctx = createContext<Pomo | null>(null);
export function usePomodoro() {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePomodoro outside PomodoroProvider");
  return v;
}

/** `left` is seconds remaining on a paused timer; null means its full length. */
type Clock = { mode: Mode; endsAt: number | null; left: number | null };
/** This tab only, so a refresh doesn't lose a session. */
const SAVED = "lifeos-pomodoro";
const FRESH: Clock = { mode: "focus", endsAt: null, left: null };

/** Runs the timer above the sections, so it keeps going whichever one is open. */
export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const [saved] = useLocalStorage<Partial<Record<Mode, number>>>("pomodoro-durations", POMO_DEFAULTS);
  const [log, setLog] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const [clock, setClock] = useState<Clock>(FRESH);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(0);
  const today = useToday();
  const { mode, endsAt } = clock;

  // Fill in any length that was never saved, so a break can't come out as NaN.
  const durations = useMemo<Record<Mode, number>>(
    () => ({ focus: saved.focus || POMO_DEFAULTS.focus, short: saved.short || POMO_DEFAULTS.short, long: saved.long || POMO_DEFAULTS.long }),
    [saved.focus, saved.short, saved.long],
  );
  const running = endsAt !== null;
  const remaining = running ? Math.max(0, Math.round((endsAt - now) / 1000)) : (clock.left ?? durations[mode] * 60);

  useEffect(() => {
    try {
      const c = JSON.parse(sessionStorage.getItem(SAVED) ?? "null") as Clock | null;
      if (c && c.mode in POMO_DEFAULTS) {
        setNow(Date.now());
        setClock(c);
      }
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      sessionStorage.setItem(SAVED, JSON.stringify(clock));
    } catch {}
  }, [clock, loaded]);

  // A new length applies at once unless a session is under way.
  const { focus, short, long } = durations;
  const [lengths, setLengths] = useState("");
  useEffect(() => {
    const next = [focus, short, long].join();
    if (lengths && next !== lengths) setClock((c) => (c.endsAt === null ? { ...c, left: null } : c));
    setLengths(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, short, long]);

  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => {
      const t = Date.now();
      // Only the second shown matters, so nothing redraws in between.
      setNow(endsAt - Math.round((endsAt - t) / 1000) * 1000);
      if (t < endsAt) return;
      clearInterval(id);
      try {
        chime();
      } catch {}
      if (mode === "focus") {
        // Counted on the day it finished, even if this tab only noticed later.
        const day = dayKey(new Date(endsAt));
        const n = (log[day] ?? 0) + 1;
        setLog((l) => ({ ...l, [day]: (l[day] ?? 0) + 1 }));
        setClock({ mode: n % 4 === 0 ? "long" : "short", endsAt: null, left: null });
      } else setClock(FRESH);
    };
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, mode, log, setLog]);

  useEffect(() => {
    setTimerTitle(running ? `${formatClock(remaining)} · ${LABEL[mode]}` : null);
  }, [remaining, running, mode]);
  useEffect(() => {
    setPomoStatus(!running ? "idle" : mode === "focus" ? "focus" : "break");
  }, [running, mode]);
  useEffect(
    () => () => {
      setPomoStatus("idle");
      setTimerTitle(null);
    },
    [],
  );

  const setMode = useCallback((m: Mode) => setClock({ mode: m, endsAt: null, left: null }), []);
  const reset = useCallback(() => setClock((c) => ({ ...c, endsAt: null, left: null })), []);
  const toggle = useCallback(() => {
    const t = Date.now();
    setNow(t);
    setClock({ mode, endsAt: running ? null : t + remaining * 1000, left: running ? remaining : null });
  }, [mode, running, remaining]);

  const completedToday = log[today] ?? 0;
  const value = useMemo(() => ({ mode, remaining, running, durations, completedToday, setMode, toggle, reset }), [mode, remaining, running, durations, completedToday, setMode, toggle, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
