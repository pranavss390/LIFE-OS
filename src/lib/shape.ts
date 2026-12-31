/**
 * Saved entries are only text in the browser, so one can come back damaged: half written, edited
 * by an older version, or from a backup that was changed by hand. `mend` returns a value the pages
 * can always draw: missing fields get a plain default and an item that can't be read is left out.
 * The text as it was found is set aside under `lifeos-damaged:` before anything new is saved over it.
 */
import { ASIDE } from "@/lib/backup";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{1,2}:\d{2}$/;
type Test = (v: unknown) => boolean;
const day: Test = (v) => typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00"));
const time: Test = (v) => typeof v === "string" && TIME.test(v);
const moment: Test = (v) => typeof v === "string" && !Number.isNaN(Date.parse(v));
const num: Test = (v) => typeof v === "number" && Number.isFinite(v);
const text: Test = (v) => typeof v === "string";
const bool: Test = (v) => typeof v === "boolean";
const texts: Test = (v) => Array.isArray(v) && v.every(text);
const nums: Test = (v) => Array.isArray(v) && v.every(num);
const oneOf = (...all: unknown[]): Test => (v) => all.includes(v);
const orNull = (t: Test): Test => (v) => v === null || t(v);

interface Item {
  must?: Record<string, Test>;
  /** a wrong or missing one gets this instead */
  or?: Record<string, [Test, unknown]>;
  /** fine to be missing, dropped when wrong */
  may?: Record<string, Test>;
}

const CATEGORY = oneOf("class", "study", "body", "mind", "admin");
const EXERCISE: Item = { or: { name: [text, "Exercise"], sets: [num, 0], reps: [num, 0], weight: [num, 0] } };
const parts: Test = (v) => Array.isArray(v) && v.every((p) => isObj(p) && text(p.name) && Array.isArray(p.items) && p.items.every((i) => isObj(i) && text(i.name)));

const LISTS: Record<string, Item> = {
  tasks: { must: { text }, or: { priority: [oneOf("A", "B", "C"), "B"], done: [bool, false] } },
  schedule: { must: { start: time, end: time }, or: { title: [text, "Untitled"], category: [CATEGORY, "study"] }, may: { days: nums, date: day, skip: texts, since: day, until: day, place: text } },
  "term-events": { must: { start: day }, or: { title: [text, "Untitled"], kind: [oneOf("exam", "submission", "oncall", "test", "holiday", "other"), "other"] }, may: { end: day, time, note: text, remind: orNull((v) => isObj(v) && num(v.days)) } },
  reminders: { must: { dueAt: moment }, or: { title: [text, "Reminder"], note: [text, ""], channel: [text, "browser"], repeat: [oneOf("none", "daily", "weekly"), "none"], fired: [bool, false] }, may: { lead: num } },
  habits: { must: { name: text } },
  reading: { must: { title: text }, or: { author: [text, ""], kind: [text, "Textbook"], current: [num, 0], total: [num, 0] } },
  flashcards: { or: { deck: [text, "General"], front: [text, ""], back: [text, ""], box: [num, 1] } },
  briefs: { or: { name: [text, "Untitled case"], citation: [text, ""], course: [text, ""], facts: [text, ""], issue: [text, ""], holding: [text, ""], reasoning: [text, ""], status: [oneOf("to-brief", "briefed", "reviewed"), "to-brief"] }, may: { firac: isObj } },
  citations: { must: { cite: text }, or: { note: [text, ""], tags: [texts, []] } },
  checkins: { must: { at: moment }, or: { mood: [num, 3], focus: [num, 3], energy: [num, 3], note: [text, ""] } },
  "notes-courses": { or: { name: [text, "Course"], color: [text, "gold"], createdAt: [num, 0] } },
  "notes-pages": { must: { courseId: text }, or: { parentId: [orNull(text), null], title: [text, ""], icon: [text, ""], createdAt: [num, 0], updatedAt: [num, 0], order: [num, 0] } },
  notes: { must: { text }, or: { createdAt: [moment, "2026-01-01T00:00:00.000Z"], pinned: [bool, false] } },
  recipes: { must: { title: text }, or: { serves: [orNull(num), null], prep: [orNull(num), null], cook: [orNull(num), null], tags: [texts, []], parts: [parts, []], steps: [texts, []], added: [moment, "2026-01-01T00:00:00.000Z"] }, may: { total: (v) => isObj(v) && num(v.kcal) && num(v.protein) && num(v.carbs) && num(v.fat), by: text, url: text, img: text } },
  "done-log": { must: { day }, or: { title: [text, "Untitled"], at: [num, 0], kind: [oneOf("task", "manual", "together"), "manual"] }, may: { mins: num } },
};
/** One value for each day, or for each name. */
const MAPS: Record<string, Test | Item> = {
  hydration: num,
  "pomodoro-log": num,
  "meditation-log": num,
  "pomodoro-durations": num,
  "habit-checks": texts,
  "block-done": texts,
  "block-missed": texts,
  "block-log": (v) => Array.isArray(v) && v.every((b) => isObj(b) && text(b.id) && time(b.start) && time(b.end) && text(b.title) && CATEGORY(b.category)),
  "class-sessions": { may: { mark: text, topic: text, notes: text } },
  issues: {
    or: { headline: [text, "A day in print"], standfirst: [text, ""], scene: [oneOf("court", "books", "note", "bell", "bowl", "clock"), "court"], did: [texts, []], moved: [(v) => Array.isArray(v) && v.every((m) => isObj(m) && text(m.id) && text(m.title)), []], at: [num, 0] },
    may: { line: text },
  },
  journal: { or: { morning: [text, ""], evening: [text, ""], gratitude: [text, ""] } },
};
/** Single records, where null means not set. */
const RECORDS: Record<string, Test> = {
  term: (v) => isObj(v) && text(v.name) && day(v.start) && text(v.end),
  digicampus: (v) => isObj(v) && Array.isArray(v.courses) && v.courses.every((c) => isObj(c) && text(c.name) && num(c.present) && num(c.absent) && Array.isArray(c.components) && Array.isArray(c.lessons) && c.lessons.every(Array.isArray)),
};

function mendItem(v: unknown, spec: Item, id?: string): unknown {
  if (!isObj(v)) return undefined;
  if (Object.entries(spec.must ?? {}).some(([k, t]) => !t(v[k]))) return undefined;
  let out = v;
  const set = (k: string, to: unknown) => {
    if (out === v) out = { ...v };
    if (to === undefined) delete out[k];
    else out[k] = to;
  };
  if (id !== undefined && (!text(v.id) || !v.id)) set("id", id);
  for (const [k, [t, or]] of Object.entries(spec.or ?? {})) if (!t(v[k])) set(k, or);
  for (const [k, t] of Object.entries(spec.may ?? {})) if (v[k] !== undefined && v[k] !== null && v[k] !== "" && !t(v[k])) set(k, undefined);
  return out;
}

function mendList(v: unknown[], spec: Item): unknown[] {
  let changed = false;
  const seen = new Set<unknown>();
  const out: unknown[] = [];
  v.forEach((x, i) => {
    const y = mendItem(x, spec, `mended-${i}`);
    if (y !== x) changed = true;
    if (y === undefined) return;
    // two entries under one id: the first is the one every page acts on
    if (seen.has((y as Obj).id)) return void (changed = true);
    seen.add((y as Obj).id);
    out.push(y);
  });
  return changed ? out : v;
}

function mendMap(v: Obj, spec: Test | Item): Obj {
  let out = v;
  for (const [k, x] of Object.entries(v)) {
    const y = typeof spec === "function" ? (spec(x) ? x : undefined) : mendItem(x, spec);
    if (y === x) continue;
    if (out === v) out = { ...v };
    if (y === undefined) delete out[k];
    else out[k] = y;
  }
  return out;
}

const kind = (v: unknown) => (Array.isArray(v) ? "list" : v === null ? "null" : typeof v);

/** `value` itself when it is sound, or the soundest copy that can be made of it. */
export function mend<T>(key: string, value: unknown, initial: T): T {
  if (key in RECORDS) return (value === null || RECORDS[key](value) ? value : initial) as T;
  if (key in LISTS) {
    if (!Array.isArray(value)) return initial;
    return mendList(value, LISTS[key]) as T;
  }
  if (key in MAPS) return (isObj(value) ? mendMap(value, MAPS[key]) : initial) as T;
  if (key === "metrics") return (Array.isArray(value) ? (value.every((x) => isObj(x) && day(x.date)) ? value : value.filter((x) => isObj(x) && day(x.date))) : initial) as T;
  if (key === "workout-sessions") {
    if (!isObj(value)) return initial;
    const ok = Object.entries(value).map(([d, s]) => {
      if (!isObj(s) || !Array.isArray(s.exercises) || !text(s.split)) return [d, undefined] as const;
      const exercises = mendList(s.exercises, EXERCISE);
      return [d, exercises === s.exercises && s.date === d ? s : { ...s, date: d, exercises }] as const;
    });
    return (ok.every(([d, s]) => s === value[d]) ? value : Object.fromEntries(ok.filter(([, s]) => s))) as T;
  }
  if (key === "workout-plan") return (Array.isArray(value) && value.length === 7 && value.every(text) ? value : initial) as T;
  if (key === "attendance") return (isObj(value) && num(value.target) && isObj(value.base) ? value : initial) as T;
  // everything else is a setting: it must at least be the same kind of thing
  if (initial !== null && initial !== undefined && kind(value) !== kind(initial)) return initial;
  if (typeof value === "number" && !Number.isFinite(value)) return initial;
  return value as T;
}

/** Read saved text. Damaged text is set aside, once, so nothing written over it is lost for good. */
export function readSaved<T>(key: string, raw: string | null, initial: T): T {
  if (raw === null) return initial;
  let value: unknown;
  let broken = false;
  try {
    value = JSON.parse(raw);
  } catch {
    broken = true;
  }
  const out = broken ? initial : mend(key, value, initial);
  if (broken || out !== value) setAside(key, raw);
  return out;
}

function setAside(key: string, raw: string) {
  // "null" and "" hold nothing worth keeping
  if (raw === "null" || raw === "" || key.startsWith("ai-")) return;
  try {
    if (localStorage.getItem(ASIDE + key) === null) localStorage.setItem(ASIDE + key, raw);
  } catch {
    /* no room: the damaged text itself stays where it is until something new is saved */
  }
}

/* ---------- a full device ---------- */

const FULL = "lifeos-full";
const failing = new Set<string>();

/** Save, and say so on the page when the browser refuses. True when it was saved. */
export function saveRaw(fullKey: string, raw: string): boolean {
  try {
    localStorage.setItem(fullKey, raw);
  } catch {
    failing.add(fullKey);
    window.dispatchEvent(new CustomEvent(FULL, { detail: failing.size }));
    return false;
  }
  if (failing.delete(fullKey)) window.dispatchEvent(new CustomEvent(FULL, { detail: failing.size }));
  return true;
}
export function onStorageFull(tell: (unsaved: number) => void) {
  const f = (e: Event) => tell((e as CustomEvent<number>).detail);
  window.addEventListener(FULL, f);
  return () => window.removeEventListener(FULL, f);
}
