"use client";

/**
 * The record: time counts only when a schedule block is ticked. A tick keeps a copy of the
 * block, so changing or deleting it later doesn't rewrite what was done.
 */
import { useCallback, useMemo } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import type { Done } from "@/lib/done";
import { isClass } from "@/lib/classes";
import { addDays, blockMins, blocksOn, CATEGORY, DAY_LONG, weekdayOf, type Block, type Category } from "@/lib/plan";
import { clashes, datesFor, freeSpans, toHHMM } from "@/lib/quickBlock";
import { formatTime12, toMinutes, uid } from "@/lib/utils";

export type ByDay<T> = Record<string, T[]>;
export type Copy = Pick<Block, "id" | "title" | "category" | "start" | "end">;

export interface Entry {
  block: Copy;
  day: string;
  mins: number;
  state: "done" | "missed" | "open";
  /** Its time is over, so it could have been done. */
  over: boolean;
}
export interface DayRecord {
  day: string;
  entries: Entry[];
  planned: number;
  done: number;
}

export const fmtMins = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);
export const sumMins = (entries: Entry[]) => entries.reduce((s, e) => s + e.mins, 0);
export const isDone = (e: Entry) => e.state === "done";

/** A class sync gives the same class a new id, so ticks are matched by title and start too. */
export const sameSlot = (a: Copy, b: Copy) => a.title === b.title && a.start === b.start;

export function recordOf(day: string, today: string, nowMin: number, blocks: Block[], done: string[], missed: string[], copies: Copy[]): DayRecord {
  const plan: Copy[] = blocksOn(blocks, day);
  // ticked blocks that were deleted, or replaced by a class sync, still count as they were
  const kept = copies.filter((c) => done.includes(c.id) && !plan.some((b) => b.id === c.id));
  const all = [...plan.filter((b) => !kept.some((c) => sameSlot(b, c))), ...kept];
  const entries = all
    .map((b): Entry => ({
      block: b,
      day,
      mins: Math.max(0, toMinutes(b.end) - toMinutes(b.start)),
      state: done.includes(b.id) ? "done" : missed.includes(b.id) ? "missed" : "open",
      over: day < today || (day === today && toMinutes(b.end) <= nowMin),
    }))
    .sort((a, b) => toMinutes(a.block.start) - toMinutes(b.block.start));
  return { day, entries, planned: sumMins(entries), done: sumMins(entries.filter(isDone)) };
}

export type ExtraKind = "task" | "focus" | "habit" | "workout" | "mind" | "journal" | "manual" | "together";
/** Something done outside the schedule. It's listed, with its own length if known, but doesn't add to the hours. */
export interface Extra {
  id: string;
  kind: ExtraKind;
  title: string;
  detail?: string;
  mins?: number;
  cat?: Category;
}

/** What each day holds besides blocks, read from the pages that keep it. */
export function useExtras() {
  const [log] = useLocalStorage<Done[]>("done-log", []);
  const [pomo] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const [dur] = useLocalStorage<Record<string, number>>("pomodoro-durations", { focus: 25, short: 5, long: 15 });
  const [med] = useLocalStorage<Record<string, number>>("meditation-log", {});
  const [habits] = useLocalStorage<{ id: string; name: string }[]>("habits", []);
  const [checks] = useLocalStorage<Record<string, string[]>>("habit-checks", {});
  const [sessions] = useLocalStorage<Record<string, { split: string; exercises: unknown[] }>>("workout-sessions", {});
  const [journal] = useLocalStorage<Record<string, { morning?: string; evening?: string; gratitude?: string }>>("journal", {});
  const focusLen = dur.focus || 25;

  return useCallback((day: string): Extra[] => {
    const out: Extra[] = log
      .filter((d) => d.day === day)
      .sort((a, b) => a.at - b.at)
      .map((d) => ({ id: d.id, kind: d.kind, title: d.title, mins: d.mins, cat: d.category, detail: [d.kind === "task" ? "Priorities" : d.kind === "together" ? "Studied together" : "", d.mins ? fmtMins(d.mins) : ""].filter(Boolean).join(" · ") || undefined }));
    const n = pomo[day] ?? 0;
    if (n > 0) out.push({ id: "focus", kind: "focus", title: `${n} focus ${n === 1 ? "session" : "sessions"}`, detail: fmtMins(n * focusLen), mins: n * focusLen, cat: "study" });
    if ((med[day] ?? 0) > 0) out.push({ id: "med", kind: "mind", title: "Meditated", detail: fmtMins(med[day]), mins: med[day], cat: "mind" });
    for (const id of checks[day] ?? []) {
      const h = habits.find((x) => x.id === id);
      if (h) out.push({ id: "h" + id, kind: "habit", title: h.name, detail: "Discipline kept" });
    }
    const w = sessions[day];
    if (w && w.split !== "Rest") out.push({ id: "wo", kind: "workout", title: `Training: ${w.split}`, detail: `${w.exercises.length} ${w.exercises.length === 1 ? "exercise" : "exercises"}`, cat: "body" });
    const j = journal[day];
    if (j && (j.morning || j.evening || j.gratitude)) out.push({ id: "jr", kind: "journal", title: "Wrote in the journal", cat: "mind" });
    return out;
  }, [log, pomo, med, habits, checks, sessions, journal, focusLen]);
}

export function useRecord() {
  const [blocks, setBlocks] = useLocalStorage<Block[]>("schedule", []);
  const [done, setDone] = useLocalStorage<ByDay<string>>("block-done", {});
  const [missed, setMissed] = useLocalStorage<ByDay<string>>("block-missed", {});
  const [copies, setCopies] = useLocalStorage<ByDay<Copy>>("block-log", {});

  const mark = (day: string, b: Copy, state: "done" | "missed" | "open") => {
    const without = <T,>(all: ByDay<T>, keep: (x: T) => boolean, add?: T) => ({ ...all, [day]: [...(all[day] ?? []).filter(keep), ...(add ? [add] : [])] });
    const { id, title, category, start, end } = b;
    const ids = [id, ...(copies[day] ?? []).filter((c) => sameSlot(c, b)).map((c) => c.id)];
    setDone((all) => without(all, (x) => !ids.includes(x), state === "done" ? id : undefined));
    setMissed((all) => without(all, (x) => !ids.includes(x), state === "missed" ? id : undefined));
    setCopies((all) => without(all, (x) => !ids.includes(x.id), state === "done" ? { id, title, category, start, end } : undefined));
  };

  return useMemo(
    () => ({
      blocks,
      setBlocks,
      mark,
      dayRecord: (day: string, today: string, nowMin: number) => recordOf(day, today, nowMin, blocks, done[day] ?? [], missed[day] ?? [], copies[day] ?? []),
      doneIds: (day: string) => {
        const ids = done[day] ?? [];
        const kept = (copies[day] ?? []).filter((c) => ids.includes(c.id));
        return [...ids, ...blocksOn(blocks, day).filter((b) => !ids.includes(b.id) && kept.some((c) => sameSlot(b, c))).map((b) => b.id)];
      },
    }),
    // the setters are stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blocks, done, missed, copies],
  );
}

/**
 * Change a block. A repeating one changes from today on, or from tomorrow if today's is settled:
 * the old version ends the day before, so past days still show what was planned then. Classes keep
 * their id, which their notes use.
 */
export function reviseBlock(blocks: Block[], next: Block, today: string, todaySettled: boolean): Block[] {
  const old = blocks.find((b) => b.id === next.id);
  if (!old) return [...blocks, next];
  const from = todaySettled ? addDays(today, 1) : today;
  if (old.date || isClass(old) || (old.since && old.since >= from)) return blocks.map((b) => (b.id === next.id ? next : b));
  const fresh: Block = { ...next, id: uid() };
  if (!fresh.date) fresh.since = from;
  delete fresh.until;
  return [...blocks.map((b) => (b.id === old.id ? { ...old, until: addDays(from, -1) } : b)), fresh];
}

export interface Insight {
  key: string;
  lead: string;
  detail: string;
  /** A better time for a repeating block that keeps slipping. */
  move?: { id: string; start: number };
}

const PARTS = [
  { name: "Mornings", when: "before noon", from: 0, to: 12 * 60 },
  { name: "Afternoons", when: "between noon and 5pm", from: 12 * 60, to: 17 * 60 },
  { name: "Evenings", when: "after 5pm", from: 17 * 60, to: 24 * 60 },
];
const short = (hhmm: string) => formatTime12(hhmm).replace(":00", "");
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Up to three things worth knowing, from blocks whose time has passed. Plain arithmetic, no AI. */
export function insights(week: DayRecord[], blocks: Block[], today: string): Insight[] {
  const past = week.flatMap((d) => d.entries).filter((e) => e.over || isDone(e));
  if (!past.some(isDone)) return [];
  const rate = (es: Entry[]) => (es.length ? sumMins(es.filter(isDone)) / Math.max(1, sumMins(es)) : 0);
  const out: Insight[] = [];

  const parts = PARTS.map((p) => {
    const es = past.filter((e) => toMinutes(e.block.start) >= p.from && toMinutes(e.block.start) < p.to);
    return { ...p, mins: sumMins(es), rate: rate(es) };
  })
    .filter((p) => p.mins >= 120)
    .sort((a, b) => b.rate - a.rate);
  const best = parts[0];
  const worst = parts[parts.length - 1];
  const split = parts.length > 1 && best.rate - worst.rate >= 0.25;
  if (split) out.push({ key: "part", lead: `${best.name} hold, ${worst.name.toLowerCase()} slip.`, detail: `You finished ${pct(best.rate)} of what you planned ${best.when}, and ${pct(worst.rate)} ${worst.when}.` });

  const byTitle = new Map<string, Entry[]>();
  for (const e of past) byTitle.set(e.block.title, [...(byTitle.get(e.block.title) ?? []), e]);
  const slips = [...byTitle.entries()]
    .map(([title, es]) => ({ title, es, no: es.filter((e) => !isDone(e)) }))
    .filter((x) => x.es.length >= 3 && x.no.length / x.es.length >= 0.5)
    .sort((a, b) => b.no.length - a.no.length || sumMins(b.no) - sumMins(a.no));
  if (slips[0]) {
    const { title, es, no } = slips[0];
    const n = es.length - no.length;
    const at = new Set(no.map((e) => e.block.start));
    const item: Insight = {
      key: "slip",
      lead: n ? `${title} got done ${n} ${n === 1 ? "time" : "times"} out of ${es.length}.` : `${title} didn't get done, ${es.length} times.`,
      detail: at.size === 1 ? `It was planned for ${short(no[0].block.start)} each time you missed it.` : "",
    };
    // offer a slot in the part of the day that works, if one is free on every day it repeats
    const b = blocks.find((x) => x.id === no[no.length - 1].block.id);
    if (split && b && !b.date && !b.until && !isClass(b) && !(toMinutes(b.start) >= best.from && toMinutes(b.start) < best.to)) {
      const others = blocks.filter((x) => x.id !== b.id);
      const dates = datesFor(today, b.days ?? []);
      const len = blockMins(b);
      const lo = Math.max(best.from, 7 * 60);
      const hi = Math.min(best.to, 22 * 60);
      const free = freeSpans(others, dates, lo, hi, len)[0];
      if (free && !clashes(others, dates, free.from, free.from + len).length) item.move = { id: b.id, start: Math.ceil(free.from / 5) * 5 };
    }
    out.push(item);
  }

  const days = week.map((d) => ({ day: d.day, es: d.entries.filter((e) => e.over || isDone(e)) })).filter((d) => d.day < today);
  const heavy = days.filter((d) => sumMins(d.es) >= 180 && rate(d.es) < 0.5).sort((a, b) => rate(a.es) - rate(b.es))[0];
  if (heavy) out.push({ key: "heavy", lead: `${DAY_LONG[weekdayOf(heavy.day)]} was overplanned.`, detail: `${fmtMins(sumMins(heavy.es))} planned, ${fmtMins(sumMins(heavy.es.filter(isDone)))} done.` });

  const cats = (Object.keys(CATEGORY) as Category[]).map((c) => ({ c, es: past.filter((e) => e.block.category === c) }));
  const behind = cats.filter((x) => sumMins(x.es) >= 120 && rate(x.es) <= 0.5 && !(slips[0] && x.es.every((e) => e.block.title === slips[0].title))).sort((a, b) => rate(a.es) - rate(b.es))[0];
  if (behind) out.push({ key: "cat", lead: `${CATEGORY[behind.c].label} fell behind.`, detail: `${fmtMins(sumMins(behind.es.filter(isDone)))} done of ${fmtMins(sumMins(behind.es))}.` });

  const top = [...week].sort((a, b) => b.done - a.done)[0];
  if (top.done > 0) out.push({ key: "top", lead: `${DAY_LONG[weekdayOf(top.day)]} was your fullest day.`, detail: `${fmtMins(top.done)} done.` });
  return out.slice(0, 3);
}

/** The block with its new start, same length. */
export const movedTo = (b: Block, start: number): Block => ({ ...b, start: toHHMM(start), end: toHHMM(start + blockMins(b)) });
