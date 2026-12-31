"use client";

import { Bell, BellPlus, Lock, Mail, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/auth/Auth";
import { usePro } from "@/components/pro/Pro";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import type { MailNote } from "@/lib/gmail";
import { addDays } from "@/lib/plan";
import { CLOUD } from "@/lib/supabase";
import { dropItem } from "@/components/ui/Feedback";
import { cn, dayKey, uid } from "@/lib/utils";
import { alertAt, deleteServerReminder, leadLabel, needsServer, saveServerReminder, serverNote, type Reminder } from "./reminderCore";

const LEADS = [
  [0, "At the time"],
  [60, "1 hour before"],
  [1440, "1 day before"],
  [2880, "2 days before"],
  [10080, "1 week before"],
] as const;

/** Adds and removes reminders, with their server copy when they need one. */
export function useReminderStore() {
  const [reminders, setReminders] = useLocalStorage<Reminder[]>("reminders", []);
  const { session, email } = useAuth();
  const { isPro, openDialog } = usePro();
  const canEmail = CLOUD && !!session;

  const put = async (r: Reminder) => {
    setReminders((all) => [...all.filter((x) => x.id !== r.id), r]);
    if (!canEmail || !needsServer(r)) return;
    const ok = await saveServerReminder(r);
    setReminders((all) => all.map((x) => (x.id === r.id ? { ...x, lastResult: serverNote(r, ok, email) } : x)));
  };
  const remove = (id: string) => {
    const r = reminders.find((x) => x.id === id);
    if (r) dropItem("reminders", id, r.title, { undone: () => canEmail && !r.fired && needsServer(r) && void saveServerReminder(r) });
    if (canEmail) void deleteServerReminder(id);
  };
  return { reminders, put, remove, canEmail, isPro, openDialog };
}

/** Under a mail: set a reminder for it, or see and clear the one already set. */
export function MailReminder({ mail, store }: { mail: MailNote; store: ReturnType<typeof useReminderStore> }) {
  const { reminders, put, remove, canEmail, isPro, openDialog } = store;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState({ title: "", date: "", time: "09:00", lead: 0, alert: true, email: false });
  const set = reminders.filter((r) => r.mailId === mail.id && !r.fired);

  const start = () => {
    if (!isPro) return openDialog();
    const today = dayKey();
    const due = mail.due && mail.due > today ? mail.due : "";
    setDraft({ title: mail.action || mail.subject, date: due || addDays(today, 1), time: "09:00", lead: due > addDays(today, 1) ? 1440 : 0, alert: true, email: false });
    setError("");
    setOpen(true);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const r: Reminder = {
      id: uid(),
      title: draft.title.trim(),
      note: `From college mail: ${mail.subject}`.slice(0, 300),
      dueAt: new Date(`${draft.date}T${draft.time}`).toISOString(),
      channel: "push",
      repeat: "none",
      fired: false,
      lead: draft.lead,
      alert: draft.alert,
      hook: false,
      email: draft.email && canEmail,
      mailId: mail.id,
    };
    if (alertAt(r) <= Date.now()) return setError("That time has already passed. Pick a later one.");
    void put(r);
    setOpen(false);
  };

  return (
    <div className="mt-1.5">
      {set.map((r) => (
        <p key={r.id} className="flex items-center gap-1.5 text-[13px] text-gold">
          <Bell size={13} className="shrink-0" />
          <span className="min-w-0 truncate">
            Reminder {new Date(r.dueAt).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
            {r.lead ? ` · ${leadLabel(r.lead)}` : ""}
            {r.email ? " · email" : ""}
          </span>
          <button type="button" className="icon-btn h-6 w-6 shrink-0" aria-label={`Remove the reminder for ${mail.subject}`} onClick={() => remove(r.id)}>
            <X size={12} />
          </button>
        </p>
      ))}
      {!open && !set.length && (
        <button type="button" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-parchment-dim underline-offset-4 hover:text-gold hover:underline" onClick={start}>
          {isPro ? <BellPlus size={13} /> : <Lock size={12} />} Remind me
        </button>
      )}
      {open && (
        <form onSubmit={save} className="mt-1 space-y-2 border-l-2 border-gold pl-3">
          <input className="input" aria-label="Remind me to" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.2fr_1fr_1.2fr]">
            <input type="date" required className="input" aria-label="Date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            <input type="time" required className="input" aria-label="Time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} />
            <select className="input max-sm:col-span-2" aria-label="How early" value={draft.lead} onChange={(e) => setDraft({ ...draft, lead: Number(e.target.value) })}>
              {LEADS.map(([m, l]) => (
                <option key={m} value={m}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["alert", "Alert", Bell, true],
                ["email", "Email", Mail, canEmail],
              ] as const
            ).map(([key, label, Icon, enabled]) => (
              <button
                key={key}
                type="button"
                aria-pressed={draft[key] && enabled}
                disabled={!enabled}
                title={!enabled ? "Sign in to get reminders by email" : undefined}
                onClick={() => setDraft({ ...draft, [key]: !draft[key] })}
                className={cn("chip gap-1 px-2.5 py-1.5", draft[key] && enabled ? "border-gold bg-gold/15 text-gold" : "border-parchment/10 text-parchment-muted", !enabled && "cursor-not-allowed opacity-40")}
              >
                <Icon size={12} /> {label}
              </button>
            ))}
            <span className="ml-auto flex gap-2">
              <button type="button" className="btn-ghost min-h-[32px] px-3 py-1 text-xs" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn-gold min-h-[32px] px-3 py-1 text-xs" disabled={!draft.title.trim() || !(draft.alert || (draft.email && canEmail))}>
                Set
              </button>
            </span>
          </div>
          {draft.email && canEmail && <p className="text-[13px] text-parchment-muted">To email it, this reminder&apos;s title and the mail&apos;s subject are stored on Sepra&apos;s server.</p>}
          {error && <p className="text-[13px] text-oxblood-500">{error}</p>}
        </form>
      )}
    </div>
  );
}
