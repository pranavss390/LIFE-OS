/**
 * The plan: time blocks that repeat on chosen weekdays (a weekly timetable and daily
 * routine) or belong to one date, plus helpers for dates and weeks.
 */
import { dayKey, toMinutes } from "@/lib/utils";

export type Category = "class" | "study" | "body" | "mind" | "admin";

export interface Block {
  id: string;
  start: string;
  end: string;
  title: string;
  /** Classes are stored as "study" with `kind: "class"`; read a block's kind of time with `kindOf`. */
  category: Category;
  /** Weekdays it repeats on (0 = Sunday … 6 = Saturday). Left out: every day. */
  days?: number[];
  /** One specific date (YYYY-MM-DD). When set, the block happens only then. */
  date?: string;
  /** Dates a repeating block is skipped on. */
  skip?: string[];
  /** A repeating block's first and last date. Left out: no limit. */
  since?: string;
  until?: string;
  place?: string;
  /** Made by the timetable import or a DigiCampus sync, so a re-import can replace it. */
  src?: "timetable" | "digicampus";
  /** A class. Weekly ones show in Classes and Attendance, as well as the schedule. */
  kind?: "class";
}

export const CATEGORY: Record<Category, { label: string; dot: string; bar: string }> = {
  class: { label: "Class", dot: "bg-lecture", bar: "border-l-lecture" },
  study: { label: "Study", dot: "bg-gold", bar: "border-l-gold" },
  body: { label: "Body", dot: "bg-racing-500", bar: "border-l-racing-500" },
  mind: { label: "Mind", dot: "bg-parchment-dim", bar: "border-l-parchment-dim" },
  admin: { label: "Admin", dot: "bg-parchment-muted", bar: "border-l-parchment-muted" },
};


export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Monday-first display order of weekday numbers. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** "YYYY-MM-DD" → a Date at local noon (safe across daylight-saving changes). */
export function parseKey(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}
export const addDays = (key: string, n: number) => {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
};
export const weekdayOf = (key: string) => parseKey(key).getDay();
/** The Monday of the week containing `key`. */
export function weekStart(key: string) {
  const wd = weekdayOf(key);
  return addDays(key, -((wd + 6) % 7));
}
export const weekKeys = (key: string) => {
  const s = weekStart(key);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
};
export const prettyDate = (key: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) => parseKey(key).toLocaleDateString(undefined, opts);

/** Does this block happen on this date? */
export function onDate(b: Block, key: string) {
  if (b.date) return b.date === key;
  if (b.skip?.includes(key) || (b.since && key < b.since) || (b.until && key > b.until)) return false;
  return !b.days?.length || b.days.includes(weekdayOf(key));
}
/** The kind of time a block is: a college class, or what it was filed under. */
export const kindOf = (b: Block): Category => (b.category === "study" && (b.kind === "class" || b.src) ? "class" : b.category);
/** File a block under a kind of time, in the form it's stored in. */
export function filedAs(b: Block, c: Category): Block {
  if (c === "class") return { ...b, category: "study", kind: "class" };
  const { kind: _kind, src: _src, ...rest } = b;
  return { ...rest, category: c };
}
/** A date's blocks in order, with classes under their own category. */
export const blocksOn = (blocks: Block[], key: string) => blocks.filter((b) => onDate(b, key)).map((b) => ({ ...b, category: kindOf(b) })).sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
export const blockMins = (b: Block) => Math.max(0, toMinutes(b.end) - toMinutes(b.start));

/** "Mon–Fri", "Every day", "Tue, Thu", "14 Dec only" */
export function repeatLabel(b: Block) {
  if (b.date) return `${prettyDate(b.date)} only`;
  if (!b.days?.length || b.days.length === 7) return "Every day";
  const ds = WEEK_ORDER.filter((d) => b.days!.includes(d));
  if (ds.join() === "1,2,3,4,5") return "Mon–Fri";
  if (ds.join() === "6,0") return "Weekends";
  return ds.map((d) => DAY_SHORT[d]).join(", ");
}
