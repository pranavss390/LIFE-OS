/** One typed line, at the front door or in Jot: what it means, what the paper says about it, and how it is kept. */
import { get, put } from "@/lib/aiStore";
import { takeFirstLine } from "@/lib/entry";
import { at, atHalf, type Stretch } from "@/lib/front";
import { addDays, DAY_LONG, filedAs, parseKey, type Block, type Category } from "@/lib/plan";
import { DAY_END, guessCategory, parseBlock, toHHMM } from "@/lib/quickBlock";
import { dayKey, uid } from "@/lib/utils";

export interface Line {
  title: string;
  category: Category;
  /** minutes since midnight; left out when no time was given */
  start?: number;
  end?: number;
  date: string;
  days?: number[];
}

export function readLine(text: string, now: Date): Line | null {
  const today = dayKey(now);
  const p = parseBlock(text, today, now.getHours() * 60 + now.getMinutes(), today);
  if (!p.title) return null;
  const line: Line = { title: p.title, category: guessCategory(p.title), date: p.date ?? today, days: p.days };
  if (p.start === undefined) return line;
  return { ...line, start: p.start, end: Math.min(DAY_END, p.start + (p.mins ?? 60)) };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** 400 → "6 hours 40 minutes" */
export const spell = (m: number) => [Math.floor(m / 60) && plural(Math.floor(m / 60), "hour"), m % 60 && plural(m % 60, "minute")].filter(Boolean).join(" ");
const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** What the page says under the headline. */
export function sayLine(line: Line | null, now: Date): string {
  if (!line) return "A class, an errand, a deadline. Say when, like “at 5”, and it finds its place in your day.";
  const today = dayKey(now);
  const m = now.getHours() * 60 + now.getMinutes();
  if (line.start === undefined) {
    const when = line.days || line.date === today ? "" : ` for ${DAY_LONG[parseKey(line.date).getDay()]}`;
    return `No time given, so it goes to the top of your list${when}. Add one, like “at 5”, and it goes in your day.`;
  }
  if (line.days) return `${line.days.length === 0 || line.days.length === 7 ? "Every day" : `Every ${list(line.days.map((d) => DAY_LONG[d]))}`} at ${atHalf(line.start)}. Say it once and it is in every week.`;
  if (line.date !== today) {
    const name = line.date === addDays(today, 1) ? "tomorrow" : parseKey(line.date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    return `That is ${name}, at ${atHalf(line.start)}. It will be waiting on that day's front page.`;
  }
  const wait = line.start - m;
  if (wait > 0) return `You are free until then. That is ${spell(wait)}.`;
  if (line.end! > m) return `That is on now, until ${at(line.end!)}. Nothing else is planned after it.`;
  return "That time has gone today, so it goes in as done. Say “tomorrow” to plan ahead.";
}

/** The line as a block on the day's strip, if it falls today. */
export function stripLine(line: Line | null, now: Date): Stretch[] {
  if (line?.start === undefined) return [];
  if (line.days ? line.days.length && !line.days.includes(now.getDay()) : line.date !== dayKey(now)) return [];
  const m = now.getHours() * 60 + now.getMinutes();
  const past = line.end! <= m;
  return [{ id: "line", title: line.title, category: line.category, start: line.start, end: line.end!, past, now: !past && line.start <= m }];
}

/** The line as a block of the schedule. It must have a time. */
export function blockOf({ title, start, end, days, date, category }: Line): Block {
  return filedAs({ id: uid(), title, start: toHHMM(start!), end: toHHMM(end!), category, ...(days ? { days } : { date }) }, category);
}

/** Put the line typed at the door into the paper it opened. */
export function saveFirstLine(now = new Date()) {
  const line = readLine(takeFirstLine(), now);
  if (!line) return;
  try {
    if (line.start !== undefined) {
      put("schedule", [...get<Block[]>("schedule", []), blockOf(line)]);
    } else put("tasks", [{ id: uid(), text: line.title, priority: "A", done: false }, ...get<object[]>("tasks", [])]);
  } catch {
    /* no room to save: the page says so itself */
  }
}
