/**
 * The late edition: how a finished day is told, what waits for the next one, and the page kept of it.
 * Plain rules, like the front page. Nothing here is written by AI, and nothing counts a streak.
 */
import { capital, inWords } from "@/lib/desk";
import { at, atHalf, same } from "@/lib/front";
import { addDays, blockMins, blocksOn, kindOf, parseKey, type Block, type Category } from "@/lib/plan";
import { freeSpans, toHHMM } from "@/lib/quickBlock";
import type { DayRecord, Extra } from "@/lib/record";
import { toMinutes } from "@/lib/utils";

export type IssueScene = "court" | "books" | "note" | "bell" | "bowl" | "clock";
/** One closed day, as it was printed. Saved under `issues`, by date. */
export interface Issue {
  headline: string;
  standfirst: string;
  scene: IssueScene;
  did: string[];
  moved: { id: string; title: string; at?: string }[];
  line?: string;
  /** when it was put to bed */
  at: number;
}
export type Issues = Record<string, Issue>;

export interface Did {
  title: string;
  mins: number;
  cat?: Category;
}
export interface Waiting {
  id: string;
  title: string;
  mins: number;
}
export interface Move extends Waiting {
  /** minutes into the next day; undefined when there is no room */
  start?: number;
}

const EVENING = 18 * 60;
const SMALL_HOURS = 4; // until 4 am the paper is still last night's

/** The day that can be closed now, if any: its last block is over and nothing is due before midnight. */
export function closingDay(now: Date, today: string, blocks: Block[], done: Record<string, string[]>, due: number[], used: (day: string) => boolean): string | null {
  const min = now.getHours() * 60 + now.getMinutes();
  if (now.getHours() < SMALL_HOURS) {
    const last = addDays(today, -1);
    const on = blocksOn(blocks, today).some((b) => toMinutes(b.start) <= min && toMinutes(b.end) > min);
    return !on && used(last) ? last : null;
  }
  if (min < EVENING || due.some((m) => m > min)) return null;
  const left = blocksOn(blocks, today).some((b) => toMinutes(b.end) > min && !done[today]?.includes(b.id));
  return !left && used(today) ? today : null;
}

/** Everything done in a day, one line for each thing however many sittings it took. */
export function didIn(rec: Pick<DayRecord, "entries">, extras: Extra[]): Did[] {
  const out: Did[] = [];
  const add = (title: string, mins: number, cat?: Category) => {
    const t = title.trim() || "Untitled";
    const had = out.find((d) => same(d.title, t));
    if (had) had.mins += mins;
    else out.push({ title: t, mins, cat });
  };
  for (const e of rec.entries) if (e.state === "done") add(e.block.title, e.mins, e.block.category);
  for (const x of extras) add(x.title, x.mins ?? 0, x.cat);
  return out;
}

const FITS = 26;
const SCENE: Record<Category, IssueScene> = { class: "court", study: "books", body: "bell", mind: "bowl", admin: "note" };

/** The picture is of whatever took the most time. */
export function sceneFor(did: Did[]): IssueScene {
  const by = new Map<IssueScene, number>();
  for (const d of did) {
    const s: IssueScene = /^\d+ focus sessions?$/.test(d.title) ? "clock" : d.cat ? SCENE[d.cat] : "note";
    by.set(s, (by.get(s) ?? 0) + Math.max(5, d.mins));
  }
  return [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "note";
}

export function lateStory(o: { did: Did[]; left: string[]; next: string; morning?: { title: string; start: number }; soon?: string }): { headline: string; standfirst: string } {
  const { did, left, next } = o;
  const n = did.length;
  const waits = left.length === 1 && left[0].length <= FITS ? left[0] : left.length ? "the rest" : "";
  const headline = n
    ? waits
      ? `${capital(inWords(n))} done, and ${waits} can wait until ${next}`
      : `${capital(inWords(n))} done, and nothing left over`
    : waits
      ? `${capital(waits === "the rest" ? "it" : waits)} can wait until ${next}`
      : `A quiet day, and ${next} is a clean page`;
  const said: string[] = [];
  const total = did.reduce((s, d) => s + d.mins, 0);
  const big = [...did].sort((a, b) => b.mins - a.mins)[0];
  if (big && n > 1 && big.mins >= 60 && big.mins * 2 >= total) said.push(`${big.title} took most of the day.`);
  if (o.soon) said.push(`${o.soon}.`);
  const m = o.morning;
  if (!m) said.push(`Nothing is booked on ${next}.`);
  else if (m.start >= 13 * 60) said.push(`Nothing is booked on ${next} until ${at(m.start)}.`);
  else if (m.start >= 9 * 60) said.push(`${next} starts at ${at(m.start)}, so you can sleep until ${at(Math.min(m.start - 120, 9 * 60))}.`);
  else said.push(`${next} starts at ${atHalf(m.start)} with ${m.title}.`);
  return { headline, standfirst: said.join(" ") };
}

/** A past day nobody closed still gets its page, from what was ticked. */
export function printedLater(did: Did[]): Pick<Issue, "headline" | "standfirst" | "scene" | "did"> | null {
  if (!did.length) return null;
  const top = [...did].sort((a, b) => b.mins - a.mins)[0];
  const n = did.length - 1;
  return {
    headline: !n ? top.title : top.title.length <= 34 ? `${top.title}, and ${inWords(n)} more` : `${capital(inWords(n + 1))} things done`,
    standfirst: "",
    scene: sceneFor(did),
    did: did.map((d) => d.title),
  };
}

/** What was planned or wanted today and did not happen. Classes and repeating blocks come round by themselves. */
export function waitingFrom(rec: Pick<DayRecord, "entries">, blocks: Block[], tasks: { id: string; text: string; done: boolean; priority: string }[], next: string): Waiting[] {
  const there = blocksOn(blocks, next).map((b) => b.title);
  const out: Waiting[] = [];
  const add = (w: Waiting) => {
    if (w.title && ![...there, ...out.map((x) => x.title)].some((t) => same(t, w.title))) out.push(w);
  };
  for (const e of rec.entries) {
    const b = blocks.find((x) => x.id === e.block.id);
    if (e.state !== "done" && b?.date && kindOf(b) !== "class") add({ id: b.id, title: b.title.trim(), mins: blockMins(b) });
  }
  for (const t of [...tasks].filter((t) => !t.done && t.priority !== "C").sort((a, b) => a.priority.localeCompare(b.priority))) add({ id: t.id, title: t.text.trim(), mins: 60 });
  return out;
}

/** Give each one a free time in working hours, a breath apart, in the order they matter. */
export function placeIn(waiting: Waiting[], blocks: Block[], day: string): Move[] {
  const taken = [...blocks];
  return waiting.map((w) => {
    const mins = Math.min(120, Math.max(30, Math.round(w.mins / 15) * 15));
    for (const s of freeSpans(taken, [day], 9 * 60, 21 * 60, mins)) {
      const start = Math.ceil((s.from + (s.from > 9 * 60 ? 10 : 0)) / 15) * 15;
      if (start + mins > s.to) continue;
      taken.push({ id: `~${w.id}`, title: w.title, category: "study", date: day, start: toHHMM(start), end: toHHMM(start + mins) });
      return { ...w, mins, start };
    }
    return { ...w, mins };
  });
}

export const weekdayName = (key: string) => parseKey(key).toLocaleDateString("en-GB", { weekday: "long" });
