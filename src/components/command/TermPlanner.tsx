"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  BellOff,
  Bookmark,
  CalendarRange,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Lock,
  Mail,
  Pencil,
  PhoneCall,
  Plus,
  Settings2,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { useAuth } from "@/components/auth/Auth";
import { usePro } from "@/components/pro/Pro";
import { CLOUD } from "@/lib/supabase";
import { cn, dayKey, formatTime12, uid } from "@/lib/utils";
import { layOut, TERM_SYSTEM_DEFAULT, TERM_SYSTEMS, withAuto, type TermSystem } from "@/lib/termSystem";
import { alertAt, deleteServerReminder, needsServer, saveServerReminder, type Reminder } from "./reminderCore";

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
  exam: { label: "Exam", icon: GraduationCap, dot: "bg-oxblood-500", text: "text-oxblood-500 border-oxblood-500/40", ranged: false },
  submission: { label: "Submission window", icon: FileText, dot: "bg-gold", text: "text-gold border-gold/40", ranged: true },
  oncall: { label: "On call", icon: PhoneCall, dot: "bg-racing-500", text: "text-racing-500 border-racing-500/40", ranged: false },
  test: { label: "Class test", icon: ClipboardCheck, dot: "bg-oxblood-500/60", text: "text-oxblood-500/80 border-oxblood-500/30", ranged: false },
  holiday: { label: "Break", icon: Sun, dot: "bg-parchment-muted", text: "text-parchment-muted border-parchment-muted/40", ranged: true },
  other: { label: "Other", icon: Bookmark, dot: "bg-gold/50", text: "text-gold/80 border-gold/30", ranged: false },
};

const REMIND_DAYS = [
  [0, "On the day"],
  [1, "1 day before"],
  [2, "2 days before"],
  [3, "3 days before"],
  [7, "1 week before"],
] as const;

/* ---------- dates (all local, no time zones) ---------- */
const parse = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
const addDays = (ymd: string, n: number) => {
  const d = parse(ymd);
  d.setDate(d.getDate() + n);
  return dayKey(d);
};
const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
const short = (ymd: string) => parse(ymd).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const withDay = (ymd: string) => parse(ymd).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

function inDays(n: number) {
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

/** The day that matters for reminders and countdowns: a window's closing day, else its start. */
const keyDay = (e: TermEvent) => (KINDS[e.kind].ranged && e.end ? e.end : e.start);
const lastDay = (e: TermEvent) => e.end && e.end > e.start ? e.end : e.start;

function countdown(e: TermEvent, today: string) {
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

function whenText(e: TermEvent) {
  const t = e.time ? ` · ${formatTime12(e.time)}` : "";
  if (e.end && e.end > e.start) return `${short(e.start)} – ${withDay(e.end)}${t}`;
  return `${withDay(e.start)}${t}`;
}

const reminderId = (id: string) => `term-${id}`;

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

function seedTerm(): { term: Term; events: TermEvent[] } {
  const t = dayKey();
  return {
    term: { name: "This trimester", start: addDays(t, -21), end: addDays(t, 77) },
    events: [
      { id: uid(), kind: "oncall", title: "On call (example)", start: addDays(t, 4), time: "08:00" },
      { id: uid(), kind: "test", title: "Class test (example)", start: addDays(t, 9), time: "10:00" },
      { id: uid(), kind: "submission", title: "Research paper (example)", start: addDays(t, 18), end: addDays(t, 25), time: "23:59" },
      { id: uid(), kind: "exam", title: "End-term exam (example)", start: addDays(t, 68), time: "09:30" },
    ],
  };
}

const EMPTY_DRAFT = { id: "", kind: "exam" as TermKind, title: "", start: "", end: "", time: "", note: "", days: -1, alert: true, email: false };

/** The long view: the whole trimester, its exams, windows and on-call days, with reminders. */
export function TermPlanner() {
  const now = useNow(60_000);
  const today = now ? dayKey(now) : "";
  const [term, setTerm, { hydrated }] = useLocalStorage<Term | null>("term", null);
  const [events, setEvents] = useLocalStorage<TermEvent[]>("term-events", []);
  const [reminders, setReminders] = useLocalStorage<Reminder[]>("reminders", []);
  const { session } = useAuth();
  const { isPro, openDialog } = usePro();
  const canEmail = CLOUD && !!session;

  const [sys, setSys] = useLocalStorage<TermSystem>("term-system", TERM_SYSTEM_DEFAULT);
  const [sysDraft, setSysDraft] = useState<TermSystem>(TERM_SYSTEM_DEFAULT);
  const [editTerm, setEditTerm] = useState(false);
  const [termDraft, setTermDraft] = useState<Term>({ name: "", start: "", end: "" });
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [showPast, setShowPast] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // First visit: an example term so the panel shows what it is for.
  useEffect(() => {
    if (!hydrated || term) return;
    try {
      if (localStorage.getItem("lifeos:term-seeded")) return;
      localStorage.setItem("lifeos:term-seeded", "1");
    } catch {
      return;
    }
    const s = seedTerm();
    setTerm(s.term);
    setEvents(s.events);
  }, [hydrated, term, setTerm, setEvents]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  /* ---------- reminders ---------- */
  const syncReminder = async (e: TermEvent | null, prevId: string) => {
    const rid = reminderId(prevId);
    const prev = reminders.find((r) => r.id === rid);
    const next = e ? reminderFor(e) : null;
    if (next) {
      if (prev && prev.dueAt === next.dueAt && prev.lead === next.lead) next.fired = prev.fired;
      else if (new Date(next.dueAt).getTime() < Date.now()) next.fired = true; // event already past
    }
    setReminders((all) => {
      const rest = all.filter((r) => r.id !== rid);
      return next ? [...rest, next] : rest;
    });
    if (!canEmail) return;
    if (next && !next.fired && needsServer(next)) {
      const ok = await saveServerReminder(next);
      const what = next.email ? "email" : "closed-tab alert";
      setReminders((all) => all.map((r) => (r.id === rid ? { ...r, lastResult: ok ? `${what} scheduled` : `${what} ✗ not saved, check connection` } : r)));
      if (!ok) flash(`The ${what} reminder couldn't be saved. Check your connection and save again.`);
    } else if (prev) {
      await deleteServerReminder(rid);
    }
  };

  /* ---------- events ---------- */
  const openNew = () => {
    setDraft({ ...EMPTY_DRAFT, start: today && term && today < term.start ? term.start : today });
    setFormOpen(true);
  };

  const openEdit = (e: TermEvent) => {
    setDraft({
      id: e.id,
      kind: e.kind,
      title: e.title,
      start: e.start,
      end: e.end ?? "",
      time: e.time ?? "",
      note: e.note ?? "",
      days: e.remind ? e.remind.days : -1,
      alert: e.remind?.alert ?? true,
      email: e.remind?.email ?? false,
    });
    setFormOpen(true);
  };

  const ranged = KINDS[draft.kind].ranged;
  const remindOn = draft.days >= 0 && isPro;
  const noChannel = remindOn && !draft.alert && !(draft.email && canEmail);

  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!draft.title.trim() || !draft.start || noChannel) return;
    const end = draft.end && draft.end > draft.start ? draft.end : undefined;
    const e: TermEvent = {
      id: draft.id || uid(),
      kind: draft.kind,
      title: draft.title.trim(),
      start: draft.start,
      end,
      time: draft.time || undefined,
      note: draft.note.trim() || undefined,
      remind: remindOn ? { days: draft.days, alert: draft.alert, email: draft.email && canEmail } : null,
    };
    setEvents((all) => (draft.id ? all.map((x) => (x.id === e.id ? e : x)) : [...all, e]));
    setFormOpen(false);
    const r = reminderFor(e);
    if (r && alertAt(r) <= Date.now() && new Date(r.dueAt).getTime() > Date.now()) flash("That reminder time has already passed, so the alert goes off now.");
    void syncReminder(e, e.id);
  };

  const remove = (e: TermEvent) => {
    setEvents((all) => all.filter((x) => x.id !== e.id));
    if (draft.id === e.id) setFormOpen(false);
    void syncReminder(null, e.id);
  };

  /* ---------- term ---------- */
  const openTerm = () => {
    setTermDraft(term ?? { name: "This trimester", start: today, end: addDays(today, 90) });
    setSysDraft(sys);
    setEditTerm((o) => !o);
  };
  const saveTerm = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!termDraft.start) return;
    setSys(sysDraft);
    const name = termDraft.name.trim() || sysDraft.unit;
    // With a last day of classes, the pattern sets the exams, the end of term and the break
    if (termDraft.classesEnd && termDraft.classesEnd > termDraft.start) {
      const laid = layOut({ name, start: termDraft.start, classesEnd: termDraft.classesEnd }, sysDraft);
      setTerm({ ...laid.term, ...(term?.src ? { src: term.src } : {}) });
      setEvents((all) => withAuto(all, laid.events));
    } else {
      if (!termDraft.end || termDraft.end <= termDraft.start) return;
      const { classesEnd: _drop, ...rest } = termDraft;
      void _drop;
      setTerm({ ...rest, name });
    }
    setEditTerm(false);
  };

  /* ---------- derived ---------- */
  const total = term ? Math.max(1, diffDays(term.start, term.end)) : 1;
  const gone = term && today ? diffDays(term.start, today) : 0;
  const progress = Math.min(1, Math.max(0, gone / total));
  const left = term && today ? diffDays(today, term.end) : 0;
  const week = Math.min(Math.ceil(total / 7), Math.max(1, Math.floor(gone / 7) + 1));

  const sorted = [...events].sort((a, b) => a.start.localeCompare(b.start) || (a.time ?? "").localeCompare(b.time ?? ""));
  const upcoming = sorted.filter((e) => !today || lastDay(e) >= today);
  const past = sorted.filter((e) => today && lastDay(e) < today).reverse();
  const nextExam = upcoming.find((e) => e.kind === "exam");

  const pos = (ymd: string) => (term ? Math.min(100, Math.max(0, (diffDays(term.start, ymd) / total) * 100)) : 0);
  const months = (() => {
    if (!term) return [] as { ymd: string; label: string }[];
    const out: { ymd: string; label: string }[] = [];
    const d = parse(term.start);
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    while (dayKey(d) < term.end) {
      out.push({ ymd: dayKey(d), label: d.toLocaleDateString(undefined, { month: "short" }) });
      d.setMonth(d.getMonth() + 1);
    }
    return out;
  })();

  const row = (e: TermEvent, isPast: boolean) => {
    const k = KINDS[e.kind];
    const c = today ? countdown(e, today) : { text: "", soon: false, live: false };
    const linked = reminders.find((r) => r.id === reminderId(e.id));
    const Icon = k.icon;
    return (
      <motion.li
        key={e.id}
        layout
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, height: 0 }}
        className={cn(
          "group flex items-center gap-2 rounded-xl sm:gap-3 border border-parchment/[0.08] bg-obsidian-950/40 px-3 py-2.5",
          c.live && "border-gold/40 bg-gold/[0.05]",
          isPast && "opacity-55",
        )}
      >
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-obsidian-950/60", k.text)}>
          <Icon size={15} strokeWidth={1.7} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{e.title}</p>
          <p className="truncate text-xs text-parchment-muted">
            {k.label} · {whenText(e)}
            {e.note ? ` · ${e.note}` : ""}
          </p>
          <p className={cn("text-xs tabular sm:hidden", c.soon ? "text-gold" : "text-parchment-dim")}>{c.text}</p>
        </div>
        <span className={cn("shrink-0 text-right text-xs tabular max-sm:hidden", c.soon ? "text-gold" : "text-parchment-muted")}>{c.text}</span>
        <button
          className={cn("icon-btn shrink-0", linked ? "text-gold" : "text-parchment-dim")}
          onClick={() => openEdit(e)}
          aria-label={linked ? `Reminder set for ${e.title}` : `Add a reminder for ${e.title}`}
          title={linked ? `Reminder: ${linked.lead ? `${linked.lead / 1440} day${linked.lead === 1440 ? "" : "s"} before` : "on the day"}${linked.email ? " · email" : ""}` : "Add a reminder"}
        >
          {linked ? <Bell size={14} /> : <BellOff size={14} />}
        </button>
        <button className="icon-btn shrink-0 opacity-60 group-hover:opacity-100 max-sm:hidden" onClick={() => openEdit(e)} aria-label={`Edit ${e.title}`}>
          <Pencil size={14} />
        </button>
        <button className="icon-btn shrink-0 opacity-60 hover:text-oxblood-500 group-hover:opacity-100" onClick={() => remove(e)} aria-label={`Delete ${e.title}`}>
          <Trash2 size={14} />
        </button>
      </motion.li>
    );
  };

  return (
    <Panel
      title="The Term Ahead"
      eyebrow={term ? `${term.name} · ${short(term.start)} – ${short(term.end)}` : "Your trimester at a glance"}
      icon={CalendarRange}
      delay={0.05}
    >

      {term && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
            <p className="font-display text-3xl tabular">
              {today < term.start ? "Not begun" : today > term.end ? "Complete" : `Week ${week}`}
              <span className="ml-2 text-base text-parchment-muted">
                {today < term.start ? `starts ${inDays(diffDays(today, term.start))}` : today > term.end ? "" : `of ${Math.ceil(total / 7)}`}
              </span>
            </p>
            <p className="text-sm text-parchment-muted">
              {Math.round(progress * 100)}% gone · {Math.max(0, left)} days left
              {nextExam && today ? ` · next exam ${inDays(diffDays(today, nextExam.start))}` : ""}
            </p>
          </div>
          <ProgressBar value={progress} className="mt-3" />

          {/* timeline */}
          <div className="relative mt-5 h-12" aria-hidden>
            <div className="absolute inset-x-0 top-4 h-px bg-gold/20" />
            {months.map((m) => (
              <div key={m.ymd} className="absolute top-2 h-5 border-l border-parchment/10" style={{ left: `${pos(m.ymd)}%` }}>
                <span className="absolute left-1 top-6 font-sans text-[12.5px] font-semibold text-parchment-dim">{m.label}</span>
              </div>
            ))}
            {sorted.map((e) => {
              const k = KINDS[e.kind];
              const end = lastDay(e);
              const l = pos(e.start);
              return end !== e.start ? (
                <div
                  key={e.id}
                  className={cn("absolute top-[13px] h-1.5 rounded-full opacity-80", k.dot)}
                  style={{ left: `${l}%`, width: `${Math.max(0.8, pos(end) - l)}%` }}
                  title={`${e.title} · ${whenText(e)}`}
                />
              ) : (
                <div
                  key={e.id}
                  className={cn("absolute top-[11px] h-2.5 w-2.5 -translate-x-1/2 rotate-45 rounded-[2px] ring-2 ring-obsidian-900", k.dot)}
                  style={{ left: `${l}%` }}
                  title={`${e.title} · ${whenText(e)}`}
                />
              );
            })}
            {today >= term.start && today <= term.end && (
              <div className="absolute top-0 h-9 w-px bg-parchment" style={{ left: `${pos(today)}%` }}>
                <span className="absolute -top-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-parchment" />
              </div>
            )}
          </div>
          <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-parchment-muted">
            {(Object.keys(KINDS) as TermKind[])
              .filter((k) => events.some((e) => e.kind === k))
              .map((k) => (
                <span key={k} className="flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rotate-45 rounded-[1px]", KINDS[k].dot)} />
                  {KINDS[k].label}
                </span>
              ))}
          </div>
        </>
      )}

      {/* upcoming */}
      <div className="mb-2 flex items-center justify-between">
        <p className="font-sans text-[12.5px] font-semibold text-parchment-muted">Dates to keep</p>
        {!formOpen && (
          <button className="btn-ghost py-1 text-xs" onClick={openNew}>
            <Plus size={13} /> Add date
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {formOpen && (
          <motion.form
            onSubmit={save}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mb-3 space-y-2 rounded-xl border border-parchment/10 bg-obsidian-950/50 p-3">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(KINDS) as TermKind[]).map((k) => {
                  const Icon = KINDS[k].icon;
                  return (
                    <button
                      type="button"
                      key={k}
                      onClick={() => setDraft({ ...draft, kind: k })}
                      className={cn("chip gap-1.5", draft.kind === k ? KINDS[k].text + " bg-obsidian-950" : "border-parchment/10 text-parchment-muted")}
                      aria-pressed={draft.kind === k}
                    >
                      <Icon size={12} /> {KINDS[k].label}
                    </button>
                  );
                })}
              </div>
              <input
                className="input"
                autoFocus
                placeholder={draft.kind === "exam" ? "Contract Law final" : draft.kind === "submission" ? "Moot memorial" : draft.kind === "oncall" ? "Night shift / duty" : "What is it?"}
                aria-label="Title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
              <div className={cn("grid gap-2", ranged ? "grid-cols-2 sm:grid-cols-[1fr_1fr_auto]" : "grid-cols-[1fr_auto]")}>
                <label className="text-[11px] text-parchment-muted">
                  {ranged ? (draft.kind === "submission" ? "Opens" : "From") : "Date"}
                  <input type="date" className="input mt-0.5" aria-label={ranged ? "From" : "Date"} value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
                </label>
                {ranged && (
                  <label className="text-[11px] text-parchment-muted">
                    {draft.kind === "submission" ? "Closes" : "To"}
                    <input type="date" className="input mt-0.5" aria-label="To" min={draft.start} value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
                  </label>
                )}
                <label className={cn("text-[11px] text-parchment-muted", ranged && "col-span-2 sm:col-span-1")}>
                  {draft.kind === "submission" ? "Deadline time" : "Time (optional)"}
                  <input type="time" className="input mt-0.5" aria-label="Time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} />
                </label>
              </div>
              <input className="input" placeholder="Note: room, syllabus, portal link…" aria-label="Note" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />

              {/* reminder, small, at the end */}
              <div className="flex flex-wrap items-center gap-2 border-t border-parchment/[0.08] pt-2 text-xs">
                <Bell size={13} className="text-gold/80" />
                {isPro ? (
                  <>
                    <select
                      className="input w-auto py-1 text-xs"
                      aria-label="Remind me"
                      value={draft.days}
                      onChange={(e) => setDraft({ ...draft, days: Number(e.target.value) })}
                    >
                      <option value={-1}>No reminder</option>
                      {REMIND_DAYS.map(([d, l]) => (
                        <option key={d} value={d}>
                          {l}
                        </option>
                      ))}
                    </select>
                    {remindOn && (
                      <>
                        <button
                          type="button"
                          className={cn("chip gap-1", draft.alert ? "border-gold/50 text-gold" : "border-parchment/10 text-parchment-muted")}
                          aria-pressed={draft.alert}
                          onClick={() => setDraft({ ...draft, alert: !draft.alert })}
                        >
                          <Bell size={11} /> Alert
                        </button>
                        <button
                          type="button"
                          className={cn("chip gap-1", draft.email && canEmail ? "border-gold/50 text-gold" : "border-parchment/10 text-parchment-muted", !canEmail && "cursor-not-allowed opacity-50")}
                          aria-pressed={draft.email && canEmail}
                          disabled={!canEmail}
                          title={canEmail ? "Emailed by the server, even with the site closed" : "Sign in to get reminders by email"}
                          onClick={() => setDraft({ ...draft, email: !draft.email })}
                        >
                          <Mail size={11} /> Email
                        </button>
                        <span className="text-[11px] text-parchment-dim">{draft.time ? `at ${formatTime12(draft.time)}` : "at 9 am"}</span>
                      </>
                    )}
                  </>
                ) : (
                  <button type="button" className="flex items-center gap-1.5 text-parchment-muted hover:text-gold" onClick={() => openDialog()}>
                    <Lock size={12} /> Reminders and emails come with Pro
                  </button>
                )}
              </div>
              {noChannel && <p className="text-[11px] text-oxblood-500">Pick Alert or Email for the reminder.</p>}

              <div className="flex justify-end gap-2">
                <button type="button" className="btn-ghost py-1 text-xs" onClick={() => setFormOpen(false)}>
                  <X size={13} /> Cancel
                </button>
                <button className="btn-gold py-1 text-xs" disabled={!draft.title.trim() || !draft.start || noChannel}>
                  {draft.id ? "Save" : "Add to term"}
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {notice && <p className="mb-2 text-xs text-gold">{notice}</p>}

      {upcoming.length === 0 && !formOpen ? (
        <p className="py-6 text-center text-sm text-parchment-muted">No dates yet. Add your exams, submission windows and on-call days.</p>
      ) : (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>{upcoming.map((e) => row(e, false))}</AnimatePresence>
        </ul>
      )}

      {past.length > 0 && (
        <div className="mt-3">
          <button className="text-xs text-parchment-muted hover:text-gold" onClick={() => setShowPast((s) => !s)}>
            {showPast ? "Hide" : "Show"} past dates ({past.length})
          </button>
          {showPast && <ul className="mt-2 space-y-2">{past.map((e) => row(e, true))}</ul>}
        </div>
      )}

      {/* term settings sit at the end, not above the term */}
      <div className="mt-6 border-t border-parchment/30 pt-3">
        <button type="button" className="flex items-center gap-1.5 font-sans text-[13px] font-semibold underline-offset-4 hover:underline" onClick={openTerm} aria-expanded={editTerm}>
          <Settings2 size={13} /> {editTerm ? "Close term settings" : "Term settings: dates and how terms work at my college"}
        </button>
      </div>
      <AnimatePresence initial={false}>
        {editTerm && (
          <motion.form
            onSubmit={saveTerm}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-3 space-y-3 border border-parchment/30 p-3">
              <div>
                <p className="mb-1.5 font-sans text-[13px] font-bold">How terms work at my college</p>
                <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Term pattern">
                  {Object.values(TERM_SYSTEMS).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={sysDraft.id === p.id}
                      onClick={() => setSysDraft(p.id === "custom" && sysDraft.id === "custom" ? sysDraft : { id: p.id, unit: p.unit, examWeeks: p.examWeeks, breakWeeks: p.breakWeeks, breakLabel: p.breakLabel, repeatExams: p.repeatExams })}
                      className={cn("border px-2.5 py-1 font-sans text-[13px] font-semibold", sysDraft.id === p.id ? "border-parchment bg-parchment text-obsidian" : "border-parchment/30 text-parchment-dim hover:border-parchment")}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[12.5px] text-parchment-muted">{TERM_SYSTEMS[sysDraft.id].about}</p>
                {sysDraft.id === "custom" && (
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <label className="text-[12px] text-parchment-muted">
                      Called
                      <input className="input" value={sysDraft.unit} onChange={(e) => setSysDraft({ ...sysDraft, unit: e.target.value || "Term" })} />
                    </label>
                    <label className="text-[12px] text-parchment-muted">
                      Exam weeks
                      <input type="number" min={0} max={8} className="input" value={sysDraft.examWeeks} onChange={(e) => setSysDraft({ ...sysDraft, examWeeks: Math.max(0, Math.min(8, Number(e.target.value) || 0)) })} />
                    </label>
                    <label className="text-[12px] text-parchment-muted">
                      Break weeks
                      <input type="number" min={0} max={16} className="input" value={sysDraft.breakWeeks} onChange={(e) => setSysDraft({ ...sysDraft, breakWeeks: Math.max(0, Math.min(16, Number(e.target.value) || 0)) })} />
                    </label>
                    <label className="flex items-end gap-2 pb-2 text-[12px] text-parchment-muted">
                      <input type="checkbox" checked={sysDraft.repeatExams} onChange={(e) => setSysDraft({ ...sysDraft, repeatExams: e.target.checked })} />
                      Repeat exams next term
                    </label>
                  </div>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto] sm:items-end">
                <label className="text-[12px] text-parchment-muted">
                  Name
                  <input className="input" aria-label="Term name" placeholder={`${sysDraft.unit} II`} value={termDraft.name} onChange={(e) => setTermDraft({ ...termDraft, name: e.target.value })} />
                </label>
                <label className="text-[12px] text-parchment-muted">
                  Classes start
                  <input type="date" className="input" aria-label="Term starts" value={termDraft.start} onChange={(e) => setTermDraft({ ...termDraft, start: e.target.value })} />
                </label>
                <label className="text-[12px] text-parchment-muted">
                  Last class
                  <input type="date" className="input" aria-label="Last day of classes" value={termDraft.classesEnd ?? ""} min={termDraft.start} onChange={(e) => setTermDraft({ ...termDraft, classesEnd: e.target.value || undefined })} />
                </label>
                <label className="text-[12px] text-parchment-muted">
                  Term ends
                  <input
                    type="date"
                    className="input"
                    aria-label="Term ends"
                    disabled={!!termDraft.classesEnd}
                    title={termDraft.classesEnd ? "Set from the last class and the exam weeks" : undefined}
                    value={termDraft.classesEnd ? layOut({ name: "", start: termDraft.start || termDraft.classesEnd, classesEnd: termDraft.classesEnd }, sysDraft).term.end : termDraft.end}
                    min={termDraft.start}
                    onChange={(e) => setTermDraft({ ...termDraft, end: e.target.value })}
                  />
                </label>
                <button className="btn-gold" disabled={!termDraft.start || (!termDraft.classesEnd && (!termDraft.end || termDraft.end <= termDraft.start))}>
                  Save term
                </button>
              </div>
              <p className="text-[12px] text-parchment-muted">
                With a last class, the term ends after the exams, and the exams, the {sysDraft.breakLabel.toLowerCase()}
                {sysDraft.repeatExams ? ", and repeat exams" : ""} go on the calendar. A DigiCampus sync fills these in for you.
              </p>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </Panel>
  );
}
