/** Term dates: what kinds there are, how they read, and the reminder each one makes. */
import { Bell, Bookmark, ClipboardCheck, FileText, GraduationCap, PhoneCall, Sun } from "lucide-react";
import { dayKey, formatTime12 } from "@/lib/utils";
import type { Reminder } from "./reminderCore";

export type TermKind = "exam" | "submission" | "oncall" | "test" | "holiday" | "other";

export interface Term {
  name: string;
  start: string; // YYYY-MM-DD
  /** End of the trimester, exams included */
  end: string;
  /** Last day of classes (from DigiCampus); exams follow until `end` */
  classesEnd?: string;
  /** Set by a DigiCampus sync, so the next sync may update it */
  src?: "digicampus";
}

export interface TermEvent {
  id: string;
  kind: TermKind;
  title: string;
  start: string; // YYYY-MM-DD
  end?: string; // for windows / ranges
  time?: string; // HH:MM
  note?: string;
  /** lead in days; null/undefined = no reminder */
  remind?: { days: number; alert: boolean; email: boolean } | null;
}

export const KINDS: Record<TermKind, { label: string; icon: typeof Bell; dot: string; text: string; ranged: boolean }> = {
  exam: { label: "Exam", icon: GraduationCap, dot: "bg-oxblood-500", text: "text-parchment-dim border-parchment/30", ranged: false },
  submission: { label: "Submission window", icon: FileText, dot: "bg-gold", text: "text-parchment-dim border-parchment/30", ranged: true },
  oncall: { label: "On call", icon: PhoneCall, dot: "bg-racing-500", text: "text-racing-500 border-racing-500/40", ranged: false },
  test: { label: "Class test", icon: ClipboardCheck, dot: "bg-oxblood-500/60", text: "text-oxblood-500/80 border-oxblood-500/30", ranged: false },
  holiday: { label: "Break", icon: Sun, dot: "bg-parchment-muted", text: "text-parchment-muted border-parchment-muted/40", ranged: true },
  other: { label: "Other", icon: Bookmark, dot: "bg-gold/50", text: "text-parchment-dim border-parchment/30", ranged: false },
};

export const REMIND_DAYS = [
  [0, "On the day"],
  [1, "1 day before"],
  [2, "2 days before"],
  [3, "3 days before"],
  [7, "1 week before"],
] as const;

/* ---------- dates (all local, no time zones) ---------- */
export const parse = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addDays = (ymd: string, n: number) => {
  const d = parse(ymd);
  d.setDate(d.getDate() + n);
  return dayKey(d);
};
export const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
export const short = (ymd: string) => parse(ymd).toLocaleDateString(undefined, { day: "numeric", month: "short" });
export const withDay = (ymd: string) => parse(ymd).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

export function inDays(n: number) {
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

/** The day that matters for reminders and countdowns: a window's closing day, else its start. */
export const keyDay = (e: TermEvent) => (KINDS[e.kind].ranged && e.end ? e.end : e.start);
export const lastDay = (e: TermEvent) => e.end && e.end > e.start ? e.end : e.start;

export function countdown(e: TermEvent, today: string) {
  const s = diffDays(today, e.start);
  const end = lastDay(e);
  if (end !== e.start) {
    const c = diffDays(today, end);
    if (s > 0) return { text: `${e.kind === "submission" ? "opens" : "starts"} ${inDays(s)}`, soon: s <= 3, live: false };
    if (c >= 0) return { text: e.kind === "submission" ? (c === 0 ? "closes today" : `open · closes ${inDays(c)}`) : `on now · ends ${inDays(c)}`, soon: true, live: true };
    return { text: e.kind === "submission" ? "closed" : "over", soon: false, live: false };
  }
  return { text: inDays(s), soon: s >= 0 && s <= 3, live: s === 0 };
}

export function whenText(e: TermEvent) {
  const t = e.time ? ` · ${formatTime12(e.time)}` : "";
  if (e.end && e.end > e.start) return `${short(e.start)} – ${withDay(e.end)}${t}`;
  return `${withDay(e.start)}${t}`;
}

export const reminderId = (id: string) => `term-${id}`;

/** The Reminders entry for an event, or null. Without a time the alert goes out at 9 am. */
export function reminderFor(e: TermEvent): Reminder | null {
  if (!e.remind) return null;
  const d = parse(keyDay(e));
  const [h, m] = (e.time || "09:00").split(":").map(Number);
  d.setHours(h, m, 0, 0);
  const k = KINDS[e.kind];
  const prefix = e.kind === "submission" ? "Submission closes" : k.label;
  const span = e.end && e.end > e.start ? `${short(e.start)} – ${short(e.end)}` : withDay(e.start);
  return {
    id: reminderId(e.id),
    title: `${prefix}: ${e.title}`,
    note: [span, e.note].filter(Boolean).join(" · "),
    dueAt: d.toISOString(),
    channel: "push",
    repeat: "none",
    fired: false,
    lead: e.remind.days * 1440,
    alert: e.remind.alert,
    hook: false,
    email: e.remind.email,
    source: "term",
  };
}
