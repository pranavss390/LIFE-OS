/**
 * The front page's editor: from the day's plan, dates and attendance it picks the one
 * story that matters most, by plain rules. Nothing here is written by AI.
 */
import { courseKey, type CourseStats } from "@/lib/classes";
import type { Block, Category } from "@/lib/plan";
import { toMinutes } from "@/lib/utils";

/** Back-to-back blocks of one thing, read as a single sitting. */
export interface Stretch {
  id: string;
  title: string;
  category: Category;
  place?: string;
  start: number;
  end: number;
  /** ticked off, or its time has gone */
  past: boolean;
  now: boolean;
}
export interface Gap {
  start: number;
  end: number;
  /** something else is booked when it ends */
  before: boolean;
}
export interface Hold {
  title: string;
  start: number;
  end: number;
}
export interface Action {
  label: string;
  href?: string;
  hold?: Hold;
  do?: () => void;
}
export interface Story {
  kind: "deadline" | "attendance" | "now" | "next" | "done" | "open" | "blank";
  headline: string;
  standfirst: string;
  actions: Action[];
}
/** The parts of a term date the front page reads. */
export interface FrontDate {
  id: string;
  kind: string;
  title: string;
  start: string;
  end?: string;
  time?: string;
}

const BREAK = 20; // a pause this short between two sittings of one class still reads as one
const WORTH = 45; // the shortest gap worth naming
const LATE = 23 * 60;
export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** 13:05 → "1:05". The page is about today, so morning or evening is plain from context. */
export const at = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`;
export const atHalf = (m: number) => `${at(m)} ${m % 1440 >= 720 ? "pm" : "am"}`;
export const length = (m: number) => [Math.floor(m / 60) && `${Math.floor(m / 60)} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(" ") || "0 min";

export function stretches(day: Block[], done: Set<string>, now: number): Stretch[] {
  const out: (Stretch & { all: boolean })[] = [];
  for (const b of day) {
    const start = toMinutes(b.start);
    const end = Math.max(start, toMinutes(b.end));
    const last = out.find((s) => same(s.title, b.title) && s.category === b.category && start >= s.start && start - s.end <= BREAK && start >= s.end - 1);
    if (last) {
      last.end = Math.max(last.end, end);
      last.all &&= done.has(b.id);
      last.place = last.place === b.place ? last.place : undefined;
    } else out.push({ id: b.id, title: b.title.trim() || "Untitled", category: b.category, place: b.place, start, end, past: false, now: false, all: done.has(b.id) });
  }
  return out.map(({ all, ...s }) => {
    const past = all || s.end <= now;
    return { ...s, past, now: !past && s.start <= now };
  });
}

/**
 * The best free time left today, before `limit`. An evening with nothing after it counts for
 * less than a gap in the day: people stop, so its full length is rarely real working time.
 */
export function bestGap(day: Stretch[], now: number, limit = LATE): Gap | null {
  let best: Gap | null = null;
  const worth = (start: number, end: number, before: boolean) => (end - start) * (before ? 1 : 0.6);
  const take = (start: number, end: number, before: boolean) => {
    if (end - start >= WORTH && (!best || worth(start, end, before) > worth(best.start, best.end, best.before))) best = { start, end, before };
  };
  let from = now;
  for (const s of [...day].sort((a, b) => a.start - b.start)) {
    if (s.end <= now) continue;
    if (s.start >= limit) break;
    take(from, s.start, true);
    from = Math.max(from, s.end);
  }
  take(from, limit, false);
  return best;
}

/** Room to breathe either side, on the quarter hour, and never longer than one good sitting. */
export function holdIn(gap: Gap, title: string): Hold | null {
  const start = Math.ceil((gap.start + 5) / 15) * 15;
  const end = Math.min(Math.floor((gap.end - (gap.before ? 10 : 0)) / 15) * 15, start + 210);
  return end - start >= 30 ? { title, start, end } : null;
}
const holdAction = (h: Hold): Action => ({ label: `Hold ${at(h.start)} to ${at(h.end)} for it`, hold: h });

const lastDay = (e: FrontDate) => (e.end && e.end > e.start ? e.end : e.start);
const DUE = new Set(["submission", "exam", "test"]);
const dueMin = (e: FrontDate) => (e.time ? toMinutes(e.time) : 1439);
const revise = (e: FrontDate) => (e.kind === "submission" ? e.title : `Revise for ${e.title}`);

export function leadStory(o: {
  now: number;
  today: string;
  tomorrow: string;
  day: Stretch[];
  /** tomorrow's first block */
  morning?: Stretch;
  dates: FrontDate[];
  courses: Pick<CourseStats, "key" | "name" | "pct" | "needed">[];
  target: number;
  tasks: { text: string; done: boolean; priority: string }[];
  focus: number;
}): Story {
  const { now, day } = o;
  const on = day.find((s) => s.now);
  const next = day.filter((s) => !s.past && s.start > now).sort((a, b) => a.start - b.start)[0];
  const task = [...o.tasks].filter((t) => !t.done).sort((a, b) => a.priority.localeCompare(b.priority))[0];
  const focus: Action = { label: `Start a ${o.focus}-minute focus`, href: "#studies-focus" };
  const plan: Action = { label: "Open today's plan", href: "#command-schedule" };

  // 1. Something is due or examined today
  const due = o.dates.filter((e) => DUE.has(e.kind) && lastDay(e) === o.today && dueMin(e) > now).sort((a, b) => dueMin(a) - dueMin(b));
  if (due.length) {
    const e = due[0];
    const m = dueMin(e);
    const when = e.time ? `at ${at(m)} ${m >= 18 * 60 ? "tonight" : "today"}` : "today";
    const said: string[] = [];
    const actions: Action[] = [];
    const held = day.find((s) => !s.past && (same(s.title, e.title) || same(s.title, revise(e))));
    if (held) {
      said.push(held.now ? `You are on it now, until ${at(held.end)}.` : `You have set aside ${at(held.start)} to ${at(held.end)} for it.`);
      actions.push(focus);
    } else {
      const gap = bestGap(day, now, Math.min(m, LATE));
      if (on) said.push(`${on.title} ends at ${at(on.end)}.`);
      if (gap) {
        const straight = on && gap.start === on.end;
        if (gap.before) said.push(straight ? `Nothing is booked after that until ${at(gap.end)}, your best free stretch today.` : `Nothing is booked from ${gap.start === now ? "now" : at(gap.start)} until ${at(gap.end)}, your best free stretch today.`);
        else said.push(straight ? "Nothing is booked after that." : gap.start === now ? "Nothing else is booked before then." : `You are free from ${at(gap.start)}.`);
        const h = holdIn(gap, revise(e));
        if (h) actions.push(holdAction(h));
      } else said.push("There is no long gap left before it, so use the short ones.");
      if (!actions.length) actions.push(focus);
    }
    if (due[1]) said.push(`${due[1].title} is also due today.`);
    return { kind: "deadline", headline: e.kind === "submission" ? `${e.title} closes ${when}` : `${e.title} is ${when}`, standfirst: said.join(" "), actions: [...actions, { label: "See your term dates", href: "#studies-term" }] };
  }

  // 2. A course under the required attendance still meets today
  const low = o.courses
    .filter((c) => c.pct !== null && c.pct < o.target && c.needed > 0)
    .sort((a, b) => a.pct! - b.pct!)
    .map((c) => ({ c, s: day.find((s) => s.category === "class" && !s.past && !s.now && courseKey(s.title) === c.key) }))
    .find((x) => x.s);
  if (low?.s) {
    const { c, s } = low;
    const back = Number.isFinite(c.needed) ? (c.needed === 1 ? "This one brings it back." : `The next ${c.needed} in a row bring it back.`) : "Every class counts from here.";
    return {
      kind: "attendance",
      headline: `Go to ${s.title} at ${at(s.start)}`,
      standfirst: `It is at ${c.pct!.toFixed(1)}%, under the ${o.target}% rule. ${back}`,
      actions: [{ label: "See your attendance", href: "#studies-attendance" }, plan],
    };
  }

  const follows = (after: number) => {
    const n = day.filter((s) => !s.past && s.start >= after).sort((a, b) => a.start - b.start)[0];
    return n ? `${n.title} is next, at ${at(n.start)}.` : "Nothing else is planned after it.";
  };
  // 3. What is on now
  if (on) return { kind: "now", headline: `${on.title} until ${at(on.end)}`, standfirst: `${on.place ? `${on.place}. ` : ""}${follows(on.end)}`, actions: on.category === "class" ? [{ label: "Write class notes", href: "#studies-classes" }, plan] : [focus, plan] };

  // 4. What comes next, and the time before it
  if (next) {
    const wait = next.start - now;
    const gap = wait >= WORTH ? { start: now, end: next.start, before: true } : null;
    const h = gap && task ? holdIn(gap, task.text) : null;
    return {
      kind: "next",
      headline: `${next.title} at ${at(next.start)}`,
      standfirst: gap ? `You are free for ${length(wait)}.${task ? ` ${task.text.replace(/[.!?]?$/, "")} is at the top of your list.` : ""}` : `In ${wait} minute${wait === 1 ? "" : "s"}${next.place ? `, ${next.place}` : ""}. ${follows(next.end)}`,
      actions: [h ? holdAction(h) : focus, plan],
    };
  }

  // 5. The plan has run out: look to tomorrow
  const soon = o.dates.filter((e) => DUE.has(e.kind) && lastDay(e) === o.tomorrow)[0];
  const first = o.morning ? `Tomorrow starts with ${o.morning.title} at ${atHalf(o.morning.start)}.` : "Tomorrow has nothing planned yet.";
  if (soon) return { kind: "deadline", headline: soon.kind === "submission" ? `${soon.title} closes tomorrow` : `${soon.title} is tomorrow`, standfirst: first, actions: [focus, { label: "Plan tomorrow", href: "#command-schedule" }] };
  if (day.length) return { kind: "done", headline: "That is everything for today", standfirst: first, actions: [{ label: "Plan tomorrow", href: "#command-schedule" }, { label: "Write in the journal", href: "#mind-journal" }] };
  if (o.tasks.length || o.dates.length || o.morning) {
    const h = task ? holdIn({ start: now, end: LATE, before: false }, task.text) : null;
    return {
      kind: "open",
      headline: "Nothing is planned today",
      standfirst: task ? `${task.text.replace(/[.!?]?$/, "")} is at the top of your list.` : first,
      actions: [...(h ? [holdAction(h)] : []), { label: "Plan the day", href: "#command-schedule" }],
    };
  }
  return { kind: "blank", headline: "Your first edition is ready to fill", standfirst: "Add your classes, a task or an exam date, and this page writes itself every day.", actions: [{ label: "Add your classes", href: "#studies-classes" }, { label: "Plan today", href: "#command-schedule" }] };
}
