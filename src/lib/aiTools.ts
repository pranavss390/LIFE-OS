"use client";

/**
 * What the general assistant can do on the site. Each tool reads or writes the
 * same storage the pages use, then tells open pages to refresh.
 */
import { SCHEDULE_SEED, type Block, type Category } from "@/components/command/Schedule";
import { TASK_SEED, type Priority, type Task } from "@/components/command/PriorityTasks";
import { KINDS, reminderFor, type Term, type TermEvent, type TermKind } from "@/components/command/TermPlanner";
import { alertAt, saveEmailReminder, type Reminder } from "@/components/command/reminderCore";
import type { ToolDef } from "@/lib/ai";
import { dayKey, uid } from "@/lib/utils";

const P = "lifeos:";

function get<T>(key: string, seed: T): T {
  try {
    const raw = localStorage.getItem(P + key);
    return raw === null ? seed : (JSON.parse(raw) as T);
  } catch {
    return seed;
  }
}
/** Save, and tell any open page showing this data to update. */
function put(key: string, value: unknown) {
  const full = P + key;
  const raw = JSON.stringify(value);
  localStorage.setItem(full, raw);
  window.dispatchEvent(new CustomEvent("lifeos-storage", { detail: { key: full, raw } }));
}

export interface ToolCtx {
  isPro: boolean;
  canEmail: boolean;
}
export interface ToolResult {
  /** what the model is told */
  result: string;
  /** one line shown to the user, when something changed */
  done?: string;
}

const CATS: Category[] = ["study", "body", "mind", "admin"];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (s: unknown): s is string => typeof s === "string" && YMD.test(s) && !isNaN(Date.parse(s + "T00:00:00"));
const t12 = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
};
const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");

/* ───────────────────────── what the assistant is told about you ───────────────────────── */

export function buildContext() {
  const now = new Date();
  const blocks = [...get<Block[]>("schedule", SCHEDULE_SEED)].sort((a, b) => a.start.localeCompare(b.start));
  const tasks = get<Task[]>("tasks", TASK_SEED);
  const term = get<Term | null>("term", null);
  const events = [...get<TermEvent[]>("term-events", [])].sort((a, b) => a.start.localeCompare(b.start));
  const rems = get<Reminder[]>("reminders", []).filter((r) => !r.fired && !r.id.startsWith("term-")).slice(0, 10);
  return [
    `Now: ${now.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })} (today is ${dayKey(now)}, timezone ${Intl.DateTimeFormat().resolvedOptions().timeZone}).`,
    `DAILY SCHEDULE (a routine that repeats every day; id | time | title | category):`,
    blocks.length ? blocks.map((b) => `${b.id} | ${b.start}-${b.end} | ${b.title} | ${b.category}`).join("\n") : "(empty)",
    `PRIORITY TASKS (id | priority | text | done):`,
    tasks.length ? tasks.map((t) => `${t.id} | ${t.priority} | ${t.text} | ${t.done ? "done" : "open"}`).join("\n") : "(none)",
    `TERM: ${term ? `${term.name}, ${term.start} to ${term.end}` : "not set"}`,
    `TERM DATES (id | kind | title | start | end | time):`,
    events.length ? events.map((e) => `${e.id} | ${e.kind} | ${e.title} | ${e.start} | ${e.end ?? ""} | ${e.time ?? ""}${e.remind ? ` | reminder ${e.remind.days}d before` : ""}`).join("\n") : "(none)",
    `UPCOMING REMINDERS: ${rems.length ? rems.map((r) => `${r.title} at ${r.dueAt}`).join("; ") : "(none)"}`,
  ].join("\n");
}

export const SYSTEM_PROMPT = `You are the assistant inside Sepra OS, a personal planner for a law student. You can read their data (given below) and change it with your tools. When they tell you to add, move, remove or set something, do it with a tool straight away; don't ask for permission unless something essential is missing or ambiguous.

How the site works:
- The DAILY SCHEDULE is a routine that repeats every day, with no dates. Use it for habits and regular time blocks ("gym at 7am", "study 9 to 11:30").
- For anything that happens on one particular date, use a TERM DATE (exams, submissions, on-call, tests, breaks, other) or a REMINDER. Work out dates from "Now" below; "next Friday" means a real YYYY-MM-DD.
- PRIORITY TASKS are a to-do list ranked A (most important), B, C.
- Use ids exactly as listed when you change or remove something. Never guess an id.
- Check the schedule for clashes before adding a block; if there is one, still add it only if asked, and say so.

Style: short, plain, friendly. After acting, say what you did in one or two lines. If you can't do something (browsing the web, reading their notes or PDFs), say so briefly. For legal questions, give clear general explanations and say when they should check the source.`;

/* ───────────────────────── tool definitions ───────────────────────── */

const fn = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []): ToolDef => ({
  type: "function",
  function: { name, description, parameters: { type: "object", properties, required } },
});

export const TOOLS: ToolDef[] = [
  fn(
    "add_schedule_block",
    "Add a time block to the daily routine (repeats every day).",
    {
      start: { type: "string", description: "24-hour HH:MM, e.g. 07:00" },
      end: { type: "string", description: "24-hour HH:MM, after start" },
      title: { type: "string" },
      category: { type: "string", enum: CATS },
    },
    ["start", "end", "title", "category"],
  ),
  fn("remove_schedule_block", "Remove a block from the daily routine.", { id: { type: "string" } }, ["id"]),
  fn("add_task", "Add a priority task.", { text: { type: "string" }, priority: { type: "string", enum: ["A", "B", "C"] } }, ["text"]),
  fn("set_task_done", "Mark a priority task done or not done.", { id: { type: "string" }, done: { type: "boolean" } }, ["id", "done"]),
  fn("remove_task", "Delete a priority task.", { id: { type: "string" } }, ["id"]),
  fn(
    "add_term_date",
    "Add a dated item to the trimester planner: exam, submission window, on-call day, class test, break or other. Optionally attach a reminder.",
    {
      kind: { type: "string", enum: Object.keys(KINDS) },
      title: { type: "string" },
      start: { type: "string", description: "YYYY-MM-DD (the opening day for a window)" },
      end: { type: "string", description: "YYYY-MM-DD, only for a submission window or break (the closing day)" },
      time: { type: "string", description: "optional 24-hour HH:MM (deadline or start time)" },
      note: { type: "string" },
      remind_days_before: { type: "number", description: "optional: 0 (on the day), 1, 2, 3 or 7. Needs Pro." },
      email: { type: "boolean", description: "also email the reminder (only if the user asked, and they're signed in)" },
    },
    ["kind", "title", "start"],
  ),
  fn("remove_term_date", "Delete an item from the trimester planner.", { id: { type: "string" } }, ["id"]),
  fn(
    "set_term",
    "Set the trimester's name and its first and last day.",
    { name: { type: "string" }, start: { type: "string", description: "YYYY-MM-DD" }, end: { type: "string", description: "YYYY-MM-DD" } },
    ["start", "end"],
  ),
  fn(
    "add_reminder",
    "Set a one-off reminder (browser alert, optionally email). Needs Pro.",
    {
      title: { type: "string" },
      when: { type: "string", description: "local date and time, YYYY-MM-DDTHH:MM" },
      lead_minutes: { type: "number", description: "optional: remind this many minutes before `when`" },
      email: { type: "boolean", description: "also email it (only if the user asked, and they're signed in)" },
    },
    ["title", "when"],
  ),
  fn("add_quick_note", "Save a short note to the Commonplace quick-capture list.", { text: { type: "string" } }, ["text"]),
];

/* ───────────────────────── running a tool ───────────────────────── */

export async function runTool(name: string, a: Record<string, unknown>, ctx: ToolCtx): Promise<ToolResult> {
  try {
    switch (name) {
      case "add_schedule_block": {
        const start = str(a.start);
        const end = str(a.end);
        const title = str(a.title);
        const category = str(a.category) as Category;
        if (!HHMM.test(start) || !HHMM.test(end)) return { result: "Error: times must be 24-hour HH:MM." };
        if (end <= start) return { result: "Error: the end time must be after the start time." };
        if (!title) return { result: "Error: a title is needed." };
        const blocks = get<Block[]>("schedule", SCHEDULE_SEED);
        const clash = blocks.filter((b) => b.start < end && start < b.end).map((b) => `${b.start}-${b.end} ${b.title}`);
        put("schedule", [...blocks, { id: uid(), start, end, title, category: CATS.includes(category) ? category : "study" }]);
        return {
          result: `Added ${start}-${end} "${title}".${clash.length ? ` It overlaps: ${clash.join("; ")}.` : ""}`,
          done: `Schedule: ${t12(start)}–${t12(end)} ${title}${clash.length ? " (overlaps another block)" : ""}`,
        };
      }
      case "remove_schedule_block": {
        const blocks = get<Block[]>("schedule", SCHEDULE_SEED);
        const b = blocks.find((x) => x.id === str(a.id));
        if (!b) return { result: "Error: no schedule block with that id." };
        put("schedule", blocks.filter((x) => x.id !== b.id));
        return { result: `Removed "${b.title}".`, done: `Removed from schedule: ${b.title}` };
      }
      case "add_task": {
        const text = str(a.text);
        if (!text) return { result: "Error: the task needs text." };
        const priority = (["A", "B", "C"].includes(str(a.priority)) ? str(a.priority) : "B") as Priority;
        put("tasks", [...get<Task[]>("tasks", TASK_SEED), { id: uid(), text, priority, done: false }]);
        return { result: `Added task "${text}" (${priority}).`, done: `Task (${priority}): ${text}` };
      }
      case "set_task_done": {
        const tasks = get<Task[]>("tasks", TASK_SEED);
        const t = tasks.find((x) => x.id === str(a.id));
        if (!t) return { result: "Error: no task with that id." };
        const done = a.done !== false;
        put("tasks", tasks.map((x) => (x.id === t.id ? { ...x, done } : x)));
        return { result: `Marked "${t.text}" ${done ? "done" : "not done"}.`, done: `${done ? "Done" : "Reopened"}: ${t.text}` };
      }
      case "remove_task": {
        const tasks = get<Task[]>("tasks", TASK_SEED);
        const t = tasks.find((x) => x.id === str(a.id));
        if (!t) return { result: "Error: no task with that id." };
        put("tasks", tasks.filter((x) => x.id !== t.id));
        return { result: `Removed task "${t.text}".`, done: `Removed task: ${t.text}` };
      }
      case "set_term": {
        const start = str(a.start);
        const end = str(a.end);
        if (!validDay(start) || !validDay(end) || end <= start) return { result: "Error: dates must be YYYY-MM-DD and the end after the start." };
        const name = str(a.name) || "This trimester";
        put("term", { name, start, end } satisfies Term);
        return { result: `Term set: ${name}, ${start} to ${end}.`, done: `Term: ${name}, ${start} → ${end}` };
      }
      case "add_term_date": {
        const kind = str(a.kind) as TermKind;
        const title = str(a.title);
        const start = str(a.start);
        const end = str(a.end);
        const time = str(a.time);
        if (!KINDS[kind]) return { result: "Error: unknown kind." };
        if (!title || !validDay(start)) return { result: "Error: a title and a YYYY-MM-DD start date are needed." };
        if (end && (!validDay(end) || end < start)) return { result: "Error: the end date must be YYYY-MM-DD and not before the start." };
        if (time && !HHMM.test(time)) return { result: "Error: time must be 24-hour HH:MM." };
        const days = typeof a.remind_days_before === "number" ? Math.max(0, Math.min(30, Math.round(a.remind_days_before))) : null;
        const wantsReminder = days !== null;
        const email = a.email === true && ctx.canEmail;
        const ev: TermEvent = {
          id: uid(),
          kind,
          title,
          start,
          end: end && end > start ? end : undefined,
          time: time || undefined,
          note: str(a.note) || undefined,
          remind: wantsReminder && ctx.isPro ? { days: days!, alert: true, email } : null,
        };
        put("term-events", [...get<TermEvent[]>("term-events", []), ev]);
        let extra = "";
        if (wantsReminder && !ctx.isPro) extra = " Reminders need Pro, so no reminder was set.";
        else if (ev.remind) {
          const r = reminderFor(ev);
          if (r) {
            if (new Date(r.dueAt).getTime() < Date.now()) r.fired = true;
            put("reminders", [...get<Reminder[]>("reminders", []).filter((x) => x.id !== r.id), r]);
            if (r.email) await saveEmailReminder(r);
            extra = ` Reminder set ${days === 0 ? "on the day" : `${days} day${days === 1 ? "" : "s"} before`}${r.email ? ", with an email" : ""}.`;
          }
        }
        if (a.email === true && !ctx.canEmail) extra += " (Email needs you to be signed in.)";
        return { result: `Added ${KINDS[kind].label} "${title}" on ${start}${ev.end ? ` to ${ev.end}` : ""}.${extra}`, done: `${KINDS[kind].label}: ${title}, ${start}${ev.end ? ` → ${ev.end}` : ""}${ev.remind ? " · reminder set" : ""}` };
      }
      case "remove_term_date": {
        const events = get<TermEvent[]>("term-events", []);
        const e = events.find((x) => x.id === str(a.id));
        if (!e) return { result: "Error: no term date with that id." };
        put("term-events", events.filter((x) => x.id !== e.id));
        put("reminders", get<Reminder[]>("reminders", []).filter((r) => r.id !== `term-${e.id}`));
        return { result: `Removed "${e.title}".`, done: `Removed: ${e.title}` };
      }
      case "add_reminder": {
        if (!ctx.isPro) return { result: "Reminders need Pro. Tell the user plainly." };
        const title = str(a.title);
        const when = new Date(str(a.when));
        if (!title || isNaN(when.getTime())) return { result: "Error: need a title and a valid local date-time (YYYY-MM-DDTHH:MM)." };
        const lead = typeof a.lead_minutes === "number" ? Math.max(0, Math.min(10080, Math.round(a.lead_minutes))) : 0;
        const email = a.email === true && ctx.canEmail;
        const r: Reminder = { id: uid(), title, note: "", dueAt: when.toISOString(), channel: "push", repeat: "none", fired: false, lead, alert: true, hook: false, email };
        if (alertAt(r) <= Date.now()) return { result: "Error: that time has already passed." };
        put("reminders", [...get<Reminder[]>("reminders", []), r]);
        if (email) await saveEmailReminder(r);
        return {
          result: `Reminder set for ${when.toLocaleString()}${lead ? `, ${lead} min before` : ""}${email ? ", with an email" : ""}.${a.email === true && !ctx.canEmail ? " (Email needs sign-in, so alert only.)" : ""}`,
          done: `Reminder: ${title}, ${when.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`,
        };
      }
      case "add_quick_note": {
        const text = str(a.text);
        if (!text) return { result: "Error: the note needs text." };
        const notes = get<{ id: string; text: string; createdAt: string; pinned: boolean }[]>("notes", []);
        put("notes", [{ id: uid(), text, createdAt: new Date().toISOString(), pinned: false }, ...notes]);
        return { result: "Saved to Commonplace.", done: `Note saved: ${text.slice(0, 60)}${text.length > 60 ? "…" : ""}` };
      }
      default:
        return { result: `Error: unknown tool ${name}.` };
    }
  } catch (e) {
    return { result: `Error: ${e instanceof Error ? e.message : "that didn't work"}.` };
  }
}
