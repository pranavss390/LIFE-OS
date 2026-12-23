/**
 * Classes: the weekly class timetable lives in the shared `schedule` blocks (so it shows in
 * the Schedule, the Week and the front page and syncs with everything else). This file adds
 * the session log on top: what happened in each sitting, attendance, and the numbers.
 */
import { addDays, blocksOn, type Block } from "@/lib/plan";
import { dayKey, toMinutes } from "@/lib/utils";

export type Mark = "present" | "late" | "absent" | "cancelled";

/** One sitting of a class on one date. Stored under `${blockId}|${date}`. */
export interface Sitting {
  mark?: Mark;
  /** What was covered. */
  topic?: string;
  /** Anything else: homework, readings set, what the teacher said about the next one. */
  notes?: string;
}
export type SittingLog = Record<string, Sitting>;
export const sittingKey = (blockId: string, date: string) => `${blockId}|${date}`;

/** Totals carried in from DigiCampus (or typed by hand), up to and including `asOf`. */
export interface Baseline {
  name: string;
  held: number;
  attended: number;
  asOf: string;
}
export interface AttendanceCfg {
  /** Required attendance, 0–100. */
  target: number;
  base: Record<string, Baseline>;
  /** Address of the college's DigiCampus, for the "open" link. */
  portal?: string;
}
export const ATTENDANCE_DEFAULT: AttendanceCfg = { target: 75, base: {} };

export const MARKS: Record<Mark, { label: string; short: string; counts: boolean; attended: boolean }> = {
  present: { label: "Present", short: "P", counts: true, attended: true },
  late: { label: "Late", short: "L", counts: true, attended: true },
  absent: { label: "Absent", short: "A", counts: true, attended: false },
  cancelled: { label: "Cancelled", short: "C", counts: false, attended: false },
};

export const isClass = (b: Block) => !b.date && !!b.days?.length && (b.kind === "class" || !!b.src);
export const classesOf = (blocks: Block[]) => blocks.filter(isClass);
export const courseKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

export interface Occurrence {
  block: Block;
  date: string;
  key: string;
}

/** Every sitting between two dates (inclusive), oldest first. */
export function occurrences(classes: Block[], from: string, to: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) for (const b of blocksOn(classes, d)) out.push({ block: b, date: d, key: sittingKey(b.id, d) });
  return out;
}

/** The next sitting that hasn't started yet and isn't cancelled. */
export function nextSitting(classes: Block[], log: SittingLog, now: Date, horizon = 21): Occurrence | null {
  const today = dayKey(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i <= horizon; i++) {
    const d = addDays(today, i);
    for (const b of blocksOn(classes, d)) {
      if (i === 0 && toMinutes(b.start) <= mins) continue;
      const k = sittingKey(b.id, d);
      if (log[k]?.mark === "cancelled") continue;
      return { block: b, date: d, key: k };
    }
  }
  return null;
}

/** The sitting on now, if any. */
export function currentSitting(classes: Block[], now: Date): Occurrence | null {
  const d = dayKey(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  const b = blocksOn(classes, d).find((x) => toMinutes(x.start) <= mins && toMinutes(x.end) > mins);
  return b ? { block: b, date: d, key: sittingKey(b.id, d) } : null;
}

/** Has this sitting finished (or started) by `now`? */
export const begun = (o: Occurrence, now: Date) => {
  const today = dayKey(now);
  if (o.date !== today) return o.date < today;
  return toMinutes(o.block.start) <= now.getHours() * 60 + now.getMinutes();
};

export interface CourseStats {
  key: string;
  name: string;
  held: number;
  attended: number;
  /** Classes on the timetable since the last DigiCampus sync, not in the numbers yet. */
  sinceSync: number;
  pct: number | null;
  /** Classes you can still miss and stay at or above the target. */
  canMiss: number;
  /** Classes in a row you must attend to get back to the target. */
  needed: number;
  /** Sittings still to come before the term ends (if a term is set). */
  remaining: number | null;
  /** Best percentage you can still finish on, if every remaining class is attended. */
  best: number | null;
  /** Lessons DigiCampus didn't count (excused, "do not consider"). */
  notCounted: number;
  /** DigiCampus's lesson-by-lesson register, oldest first. */
  history: { date: string; start: string; end: string; mark: "present" | "absent" | "cancelled" | null }[];
  baseline?: Baseline;
}

/** Smallest n with (a + n) / (h + n) ≥ t. */
export const toRecover = (held: number, attended: number, t: number) => (t >= 1 ? (attended < held ? Infinity : 0) : Math.max(0, Math.ceil((t * held - attended) / (1 - t) - 1e-9)));
/** Largest k with a / (h + k) ≥ t. */
export const spare = (held: number, attended: number, t: number) => (t <= 0 ? Infinity : Math.max(0, Math.floor(attended / t - held + 1e-9)));

/**
 * Attendance comes only from DigiCampus: its totals (`base`) and lesson register (`lessons`).
 * The Sepra timetable is used only to count classes since the sync and classes left in the term.
 */
export function courseStats(opts: {
  classes: Block[];
  base: Record<string, Baseline>;
  lessons: Map<string, CourseStats["history"]>;
  target: number;
  from: string;
  now: Date;
  termEnd?: string;
}): CourseStats[] {
  const { classes, base: bases, lessons, target, from, now, termEnd } = opts;
  const t = Math.min(100, Math.max(0, target)) / 100;
  const today = dayKey(now);
  const names = new Map<string, string>();
  for (const b of classes) names.set(courseKey(b.title), b.title.trim());
  for (const [k, b] of Object.entries(bases)) if (!names.has(k)) names.set(k, b.name);

  const past = occurrences(classes, from, today).filter((o) => begun(o, now));
  const future = termEnd && termEnd >= today ? occurrences(classes, today, termEnd).filter((o) => !begun(o, now)) : null;

  return [...names.entries()].map(([key, name]) => {
    const base = bases[key];
    const held = base?.held ?? 0;
    const attended = base?.attended ?? 0;
    const sinceSync = past.filter((o) => courseKey(o.block.title) === key && (!base || o.date > base.asOf)).length;
    const history = lessons.get(key) ?? [];
    const remaining = future ? future.filter((o) => courseKey(o.block.title) === key).length : null;
    const pct = held ? (attended / held) * 100 : null;
    return {
      key,
      name,
      held,
      attended,
      sinceSync,
      pct,
      canMiss: held ? spare(held, attended, t) : 0,
      needed: held ? toRecover(held, attended, t) : 0,
      remaining,
      best: remaining !== null && held + remaining > 0 ? ((attended + remaining) / (held + remaining)) * 100 : null,
      notCounted: history.filter((h) => h.mark === "cancelled").length,
      history,
      ...(base ? { baseline: base } : {}),
    };
  });
}

/** Lessons the college has scheduled but not marked yet, from its own register. */
export const yetToCome = (history: CourseStats["history"], now: Date) => {
  const today = dayKey(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  return history.filter((h) => !h.mark && (h.date > today || (h.date === today && toMinutes(h.start) > mins)));
};
/** Of `left` more classes, how many must be attended to end at or above the target. */
export const mustAttendOf = (left: number, held: number, attended: number, t: number) => Math.max(0, Math.ceil(t * (held + left) - attended - 1e-9));

/** A percentage to two decimals, the way the college register shows it. */
export const exact = (n: number | null) => (n === null ? "—" : `${(Math.round(n * 100) / 100).toFixed(2)}%`);
