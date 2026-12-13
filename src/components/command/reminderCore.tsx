"use client";

import { useEffect, useRef } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { sendPush, sendWebhook, type ReminderChannel, type ReminderPayload } from "@/lib/notifications";
import { sb } from "@/lib/supabase";

export interface Reminder {
  id: string;
  title: string;
  note: string;
  dueAt: string; // ISO
  channel: ReminderChannel;
  repeat: "none" | "daily" | "weekly";
  fired: boolean;
  lastResult?: string;
  /** minutes before dueAt to remind */
  lead?: number;
  alert?: boolean;
  hook?: boolean;
  email?: boolean;
  /** set when the reminder belongs to a trimester event */
  source?: "term";
}

/** Event fired on window when a reminder goes off; detail is the summary line. */
export const REMINDER_FIRED = "lifeos-reminder-fired";

export function leadLabel(m: number) {
  if (!m) return "at the time";
  if (m % 1440 === 0) return `${m / 1440} day${m === 1440 ? "" : "s"} before`;
  if (m % 60 === 0) return `${m / 60} hour${m === 60 ? "" : "s"} before`;
  return `${m} min before`;
}

/** Older saved reminders only had `channel`; fill in the newer fields. */
export function norm(r: Reminder): Required<Pick<Reminder, "lead" | "alert" | "hook" | "email">> & Reminder {
  return { ...r, lead: r.lead ?? 0, alert: r.alert ?? r.channel !== "webhook", hook: r.hook ?? r.channel !== "push", email: r.email ?? false };
}

export const alertAt = (r: Reminder) => new Date(r.dueAt).getTime() - (r.lead ?? 0) * 60_000;

/* Email reminders are copied to Supabase, which sends them on a 1-minute timer even when no tab is open. */
export async function saveEmailReminder(r: Reminder) {
  const { error } = await sb()
    .from("reminders")
    .upsert({
      id: r.id,
      title: r.title,
      note: r.note,
      due_at: r.dueAt,
      lead_minutes: r.lead ?? 0,
      repeat: r.repeat,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    });
  return !error;
}
export async function deleteEmailReminder(id: string) {
  await sb().from("reminders").delete().eq("id", id);
}

/** Runs on every page: checks every 15s and sends browser alerts and webhooks for due reminders. */
export function ReminderDaemon() {
  const [reminders, setReminders, { hydrated }] = useLocalStorage<Reminder[]>("reminders", []);
  const [webhookUrl] = useLocalStorage<string>("webhook-url", "");
  const ref = useRef({ reminders, webhookUrl });
  ref.current = { reminders, webhookUrl };

  useEffect(() => {
    if (!hydrated) return;
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const now = Date.now();
        const due = ref.current.reminders.filter((r) => !r.fired && alertAt(r) <= now);
        for (const raw of due) {
          const r = norm(raw);
          const p: ReminderPayload = { id: r.id, title: r.title, note: r.note, dueAt: r.dueAt, lead: r.lead };
          const results: string[] = [];
          if (r.alert) results.push(sendPush(p) ? "alert ✓" : "alert ✗");
          if (r.hook) results.push((await sendWebhook(ref.current.webhookUrl, p)) ? "webhook ✓" : "webhook ✗");
          if (r.email) results.push("email by server");
          const result = results.join(" · ");
          window.dispatchEvent(new CustomEvent(REMINDER_FIRED, { detail: `${r.title} — ${result}` }));
          setReminders((all) =>
            all.map((x) => {
              if (x.id !== r.id) return x;
              if (x.repeat === "none") return { ...x, fired: true, lastResult: result };
              const next = new Date(x.dueAt);
              const step = x.repeat === "daily" ? 1 : 7;
              while (next.getTime() - (x.lead ?? 0) * 60_000 <= Date.now()) next.setDate(next.getDate() + step);
              return { ...x, dueAt: next.toISOString(), lastResult: result };
            }),
          );
        }
      } finally {
        busy = false;
      }
    };
    void tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, [hydrated, setReminders]);

  return null;
}
