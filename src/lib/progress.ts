"use client";

/** Reads what you've done, per day, from everywhere the app keeps it. */
import { useLocalStorage } from "@/hooks/useLocalStorage";
import type { Done } from "@/lib/done";
import { blockMins, blocksOn, SCHEDULE_SEED, type Block, type Category } from "@/lib/plan";

export type ItemKind = "task" | "focus" | "habit" | "workout" | "mind" | "block" | "journal" | "manual" | "together";
export interface Item {
  id: string;
  kind: ItemKind;
  title: string;
  detail?: string;
  at?: number;
  mins?: number;
  cat?: Category;
}
export interface DayStats {
  day: string;
  items: Item[];
  mins: Record<Category, number>;
  totalMins: number;
  focusMins: number;
  focusSessions: number;
  tasks: number;
  habits: number;
  water: number;
  blocksPlanned: number;
  blocksDone: number;
  /** anything at all happened */
  active: boolean;
}

export const emptyMins = (): Record<Category, number> => ({ study: 0, body: 0, mind: 0, admin: 0 });

interface Habit {
  id: string;
  name: string;
}
interface Workout {
  split: string;
  exercises: unknown[];
}

export function useActivity() {
  const [blocks] = useLocalStorage<Block[]>("schedule", SCHEDULE_SEED);
  const [blockDone] = useLocalStorage<Record<string, string[]>>("block-done", {});
  const [pomo] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const [dur] = useLocalStorage<Record<string, number>>("pomodoro-durations", { focus: 25, short: 5, long: 15 });
  const [med] = useLocalStorage<Record<string, number>>("meditation-log", {});
  const [habits] = useLocalStorage<Habit[]>("habits", []);
  const [checks] = useLocalStorage<Record<string, string[]>>("habit-checks", {});
  const [sessions] = useLocalStorage<Record<string, Workout>>("workout-sessions", {});
  const [water] = useLocalStorage<Record<string, number>>("hydration", {});
  const [journal] = useLocalStorage<Record<string, { morning?: string; evening?: string; gratitude?: string }>>("journal", {});
  const [log] = useLocalStorage<Done[]>("done-log", []);
  const focusLen = dur.focus || 25;

  return (day: string): DayStats => {
    const items: Item[] = [];
    const mins = emptyMins();
    const add = (i: Item) => {
      items.push(i);
      if (i.mins && i.cat) mins[i.cat] += i.mins;
    };
    for (const d of log.filter((x) => x.day === day))
      add({ id: d.id, kind: d.kind, title: d.title, at: d.at, mins: d.mins, cat: d.category ?? (d.kind === "together" ? "study" : undefined), detail: d.kind === "together" ? "Studied together" : undefined });
    const n = pomo[day] ?? 0;
    if (n > 0) add({ id: "focus", kind: "focus", title: `${n} focus session${n === 1 ? "" : "s"}`, detail: `${n * focusLen} min of deep work`, mins: n * focusLen, cat: "study" });
    if ((med[day] ?? 0) > 0) add({ id: "med", kind: "mind", title: "Meditated", detail: `${med[day]} min`, mins: med[day], cat: "mind" });
    const kept = (checks[day] ?? []).map((id) => habits.find((h) => h.id === id)).filter(Boolean) as Habit[];
    for (const h of kept) add({ id: "h" + h.id, kind: "habit", title: h.name, detail: "Discipline kept" });
    const w = sessions[day];
    if (w && w.split !== "Rest") add({ id: "wo", kind: "workout", title: `Training: ${w.split}`, detail: `${w.exercises.length} exercise${w.exercises.length === 1 ? "" : "s"} logged`, cat: "body" });
    const j = journal[day];
    if (j && (j.morning || j.evening || j.gratitude)) add({ id: "jr", kind: "journal", title: "Wrote in the journal", cat: "mind" });
    const planned = blocksOn(blocks, day);
    const ticked = planned.filter((b) => (blockDone[day] ?? []).includes(b.id));
    for (const b of ticked) add({ id: "b" + b.id, kind: "block", title: b.title, detail: "Scheduled block completed", mins: blockMins(b), cat: b.category });
    const totalMins = Object.values(mins).reduce((a, b) => a + b, 0);
    return {
      day,
      items,
      mins,
      totalMins,
      focusMins: n * focusLen,
      focusSessions: n,
      tasks: log.filter((x) => x.day === day && x.kind === "task").length,
      habits: kept.length,
      water: water[day] ?? 0,
      blocksPlanned: planned.length,
      blocksDone: ticked.length,
      active: items.length > 0,
    };
  };
}

export const fmtMins = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);
