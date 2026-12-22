"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellRing, Check, Clock, Link2, Mail, MoonStar, Repeat, Send, Settings2, Trash2, Webhook } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import {
  notificationsSupported,
  requestPushPermission,
  sendPush,
  sendWebhook,
  type ReminderChannel,
  type ReminderPayload,
} from "@/lib/notifications";
import { cn, uid } from "@/lib/utils";
import { useAuth } from "@/components/auth/Auth";
import { CLOUD } from "@/lib/supabase";
import type { Task } from "./PriorityTasks";
import { REMINDER_FIRED, alertAt, deleteServerReminder, leadLabel, needsServer, norm, resyncServerReminders, saveServerReminder, serverNote, type Reminder } from "./reminderCore";
import { PUSH_CONFIGURED, closedPushOn, disableClosedPush, enableClosedPush, pushSupported, sendTestPush } from "@/lib/webpush";

export { leadLabel };

const LEADS = [
  [0, "At the time"],
  [5, "5 min before"],
  [10, "10 min before"],
  [15, "15 min before"],
  [30, "30 min before"],
  [60, "1 hour before"],
  [1440, "1 day before"],
] as const;

function inMinutes(m: number) {
  return new Date(Date.now() + m * 60_000).toISOString();
}

/** ISO → value for <input type="datetime-local"> (local time, no seconds) */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

/** `task` is the priority whose bell was pressed: the form fills in its text. */
export function Reminders({ task = null }: { task?: Task | null }) {
  const [reminders, setReminders, { hydrated }] = useLocalStorage<Reminder[]>("reminders", []);
  const [webhookUrl] = useLocalStorage<string>("webhook-url", "");
  const [toast, setToast] = useState<string | null>(null);
  const { session, email: myEmail } = useAuth();
  const canEmail = CLOUD && !!session;
  const [closedOn, setClosedOn] = useState(false);
  const [draft, setDraft] = useState({
    title: "",
    note: "",
    when: "",
    channel: "push" as ReminderChannel,
    repeat: "none" as Reminder["repeat"],
    lead: 0 as number | "custom",
    customLead: "20",
    alert: true,
    hook: false,
    email: false,
  });

  useEffect(() => {
    setClosedOn(closedPushOn());
    setDraft((d) => ({ ...d, when: toLocalInput(inMinutes(30)) }));
  }, []);

  // Pressing a priority's bell starts its reminder here
  const titleBox = useRef<HTMLInputElement>(null);
  const [forTask, setForTask] = useState<Task | null>(null);
  useEffect(() => {
    if (!task) return;
    setForTask(task);
    setDraft((d) => ({ ...d, title: task.text }));
    titleBox.current?.focus({ preventScroll: true });
  }, [task]);

  // Seed a demo reminder the very first time
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (localStorage.getItem("lifeos:reminders") !== "[]" || localStorage.getItem("lifeos:reminders-seeded")) return;
      localStorage.setItem("lifeos:reminders-seeded", "1");
    } catch {
      return;
    }
    {
      setReminders([
        { id: uid(), title: "Hydrate & stand", note: "Drink a glass of water, stretch for two minutes.", dueAt: inMinutes(60), channel: "push", repeat: "none", fired: false },
      ]);
    }
  }, [hydrated, setReminders]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const deliver = async (raw: Reminder) => {
    const r = norm(raw);
    const p: ReminderPayload = { id: r.id, title: r.title, note: r.note, dueAt: r.dueAt, lead: r.lead };
    const results: string[] = [];
    if (r.alert) results.push((await sendPush(p)) ? "alert ✓" : "alert ✗");
    if (r.hook) results.push((await sendWebhook(webhookUrl, p)) ? "webhook ✓" : "webhook ✗");
    if (r.email) results.push("email by server");
    flash(`${r.title} — ${results.join(" · ")}`);
    return results.join(" · ");
  };

  // The checker itself runs on every page (ReminderDaemon); show its results here too.
  useEffect(() => {
    const on = (e: Event) => flash((e as CustomEvent<string>).detail);
    window.addEventListener(REMINDER_FIRED, on);
    return () => window.removeEventListener(REMINDER_FIRED, on);
  }, []);

  const leadMinutes = draft.lead === "custom" ? Math.min(10080, Math.max(0, Math.round(Number(draft.customLead) || 0))) : draft.lead;
  const noChannel = !draft.alert && !draft.hook && !(draft.email && canEmail);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim() || !draft.when || noChannel) return;
    const r: Reminder = {
      id: uid(),
      title: draft.title.trim(),
      note: draft.note.trim(),
      dueAt: new Date(draft.when).toISOString(),
      channel: draft.alert && draft.hook ? "both" : draft.hook ? "webhook" : "push",
      repeat: draft.repeat,
      fired: false,
      lead: leadMinutes,
      alert: draft.alert,
      hook: draft.hook,
      email: draft.email && canEmail,
      ...(forTask ? { taskId: forTask.id } : {}),
    };
    if (alertAt(r) <= Date.now() && r.repeat === "none") return flash("That reminder time has already passed. Pick a later time or a shorter lead.");
    setReminders((all) => [...all, r]);
    setDraft((d) => ({ ...d, title: "", note: "" }));
    setForTask(null);
    if (canEmail && needsServer(r)) {
      const ok = await saveServerReminder(r);
      setReminders((all) => all.map((x) => (x.id === r.id ? { ...x, lastResult: serverNote(r, ok, myEmail) } : x)));
    }
  };

  const remove = (r: Reminder) => {
    setReminders((all) => all.filter((x) => x.id !== r.id));
    if (canEmail) void deleteServerReminder(r.id);
  };

  const sorted = [...reminders].sort((a, b) => Number(a.fired) - Number(b.fired) || a.dueAt.localeCompare(b.dueAt));

  return (
    <Panel
      title="Reminders"
      eyebrow={canEmail ? "Alert · Email · Webhook" : "Alert · Webhook"}
      icon={BellRing}
      delay={0.15}
      tone="oxblood"
      action={
        <a href="#command-settings" className="icon-btn" aria-label="Delivery settings" title="Delivery settings">
          <Settings2 size={16} />
        </a>
      }
    >

      <form onSubmit={add} className="mb-4 space-y-2">
        <input
          ref={titleBox}
          className="input"
          aria-label="Remind me to"
          placeholder="Remind me to…"
          value={draft.title}
          onChange={(e) => {
            setDraft({ ...draft, title: e.target.value });
            if (!e.target.value) setForTask(null);
          }}
        />
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input type="datetime-local" className="input" value={draft.when} onChange={(e) => setDraft({ ...draft, when: e.target.value })} />
          <select className="input" value={draft.repeat} onChange={(e) => setDraft({ ...draft, repeat: e.target.value as Reminder["repeat"] })}>
            <option value="none">Once</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <label className="relative">
            <Clock size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gold/70" />
            <select
              className="input pl-8"
              aria-label="Remind me"
              value={String(draft.lead)}
              onChange={(e) => setDraft({ ...draft, lead: e.target.value === "custom" ? "custom" : Number(e.target.value) })}
            >
              {LEADS.map(([m, label]) => (
                <option key={m} value={m}>
                  {label}
                </option>
              ))}
              <option value="custom">Custom…</option>
            </select>
          </label>
          {draft.lead === "custom" ? (
            <label className="flex items-center gap-1.5 text-xs text-parchment-muted">
              <input
                type="number"
                min={0}
                max={10080}
                className="input w-20 text-center"
                aria-label="Minutes before"
                value={draft.customLead}
                onChange={(e) => setDraft({ ...draft, customLead: e.target.value })}
              />
              min before
            </label>
          ) : (
            <span />
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="How to remind me">
            {(
              [
                ["alert", "Alert", Bell, true],
                ["email", "Email", Mail, canEmail],
                ["hook", "Webhook", Webhook, true],
              ] as const
            ).map(([key, label, Icon, enabled]) => (
              <button
                key={key}
                type="button"
                aria-pressed={draft[key] && enabled}
                disabled={!enabled}
                title={!enabled ? "Sign in to get reminders by email" : undefined}
                onClick={() => setDraft({ ...draft, [key]: !draft[key] })}
                className={cn(
                  "chip gap-1 px-2.5 py-1.5",
                  draft[key] && enabled ? "border-gold bg-gold/15 text-gold-light" : "border-parchment/10 text-parchment-muted hover:text-parchment",
                  !enabled && "cursor-not-allowed opacity-40",
                )}
              >
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>
          <button type="submit" className="btn-oxblood" disabled={!draft.title.trim() || noChannel}>
            Set
          </button>
        </div>
        {draft.email && canEmail && (
          <p className="text-[11px] leading-relaxed text-parchment-muted">
            Emailed to <span className="text-parchment-dim">{myEmail}</span> {leadLabel(leadMinutes)}. To send it, this reminder&apos;s title and note are stored on the server.
          </p>
        )}
        {draft.alert && closedOn && canEmail && !(draft.email && canEmail) && (
          <p className="text-[11px] leading-relaxed text-parchment-muted">
            The alert arrives even with the site closed. To send it, this reminder&apos;s title and note are stored on the server.
          </p>
        )}
      </form>

      <div className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
        {sorted.length === 0 ? (
          <Empty>No reminders set.</Empty>
        ) : (
          <AnimatePresence initial={false}>
            {sorted.map((r) => (
              <motion.div
                key={r.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className={cn("group flex items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-parchment/[0.05]", r.fired && "opacity-50")}
              >
                <span className="mt-0.5 text-gold/70">
                  {r.fired ? <Check size={14} /> : norm(r).email ? <Mail size={14} /> : norm(r).alert ? <Bell size={14} /> : <Link2 size={14} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{r.title}</p>
                  <p className="flex items-center gap-1 text-[11px] tabular text-parchment-muted" suppressHydrationWarning>
                    {new Date(r.dueAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}
                    {!!r.lead && <span className="ml-1">· {leadLabel(r.lead)}</span>}
                    {r.repeat !== "none" && (
                      <>
                        <Repeat size={10} className="ml-1" /> {r.repeat}
                      </>
                    )}
                    {r.lastResult && <span className="ml-1 text-gold/60">· {r.lastResult}</span>}
                  </p>
                </div>
                <button
                  className="icon-btn h-6 w-6 transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                  aria-label="Fire now"
                  title="Fire now"
                  onClick={() => deliver(r)}
                >
                  <Send size={12} />
                </button>
                <button
                  className="icon-btn h-6 w-6 transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                  aria-label="Delete reminder"
                  onClick={() => remove(r)}
                >
                  <Trash2 size={12} />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="mt-3 rounded-lg border border-gold/30 bg-obsidian-950/80 px-3 py-2 text-xs text-gold-light"
          >
            <BellRing size={12} className="mr-1.5 inline" />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}

/** How reminders reach you: browser alerts, alerts with the site closed, and a webhook. Lives in Command › Settings. */
export function ReminderDelivery() {
  const [reminders] = useLocalStorage<Reminder[]>("reminders", []);
  const [webhookUrl, setWebhookUrl] = useLocalStorage<string>("webhook-url", "");
  const [permission, setPermission] = useState<string>("default");
  const [toast, setToast] = useState<string | null>(null);
  const { session } = useAuth();
  const canEmail = CLOUD && !!session;
  const [closedOn, setClosedOn] = useState(false);
  const [closedBusy, setClosedBusy] = useState(false);
  const [canClosed, setCanClosed] = useState(false);
  useEffect(() => {
    setPermission(notificationsSupported() ? Notification.permission : "unsupported");
    setClosedOn(closedPushOn());
    setCanClosed(pushSupported());
  }, []);
  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const toggleClosed = async () => {
    setClosedBusy(true);
    try {
      if (closedOn) {
        await disableClosedPush();
        setClosedOn(false);
        const failed = await resyncServerReminders(reminders);
        flash(failed ? `Closed-tab alerts are off, but ${failed} reminder${failed === 1 ? "" : "s"} couldn't be updated.` : "Closed-tab alerts are off on this device.");
      } else {
        const why = await enableClosedPush();
        if (why) return flash(why);
        setClosedOn(true);
        setPermission(Notification.permission);
        const failed = await resyncServerReminders(reminders);
        flash(failed ? `Closed-tab alerts are on, but ${failed} reminder${failed === 1 ? "" : "s"} couldn't be saved. Try again later.` : "Closed-tab alerts are on. Reminders with Alert now arrive even with the site closed.");
      }
    } finally {
      setClosedBusy(false);
    }
  };

  return (
    <div>
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <Bell size={14} className="text-gold" />
          Browser push
          <span
            className={cn(
              "chip",
              permission === "granted" ? "border-racing-500/50 text-racing-500" : "border-oxblood-500/50 text-oxblood-500",
            )}
          >
            {permission}
          </span>
        </div>
        {permission !== "granted" && permission !== "unsupported" && (
          <button className="btn-gold py-1 text-xs" onClick={async () => setPermission(await requestPushPermission())}>
            Enable
          </button>
        )}
      </div>
      {PUSH_CONFIGURED && (
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm">
              <MoonStar size={14} className="text-gold" />
              Alerts with the site closed
              <span className={cn("chip", closedOn ? "border-racing-500/50 text-racing-500" : "border-parchment/[0.14] text-parchment-muted")}>
                {closedOn ? "on" : "off"}
              </span>
            </div>
            <div className="flex shrink-0 gap-1.5">
              {closedOn && (
                <button className="btn-ghost py-1 text-xs" disabled={closedBusy} onClick={async () => flash(await sendTestPush())}>
                  <Send size={12} /> Test
                </button>
              )}
              <button
                className={cn(closedOn ? "btn-ghost" : "btn-gold", "py-1 text-xs")}
                disabled={closedBusy || !canEmail || (!canClosed && !closedOn)}
                title={!canEmail ? "Sign in first" : !canClosed ? "This browser can't receive them" : undefined}
                onClick={toggleClosed}
              >
                {closedBusy ? "…" : closedOn ? "Turn off" : "Turn on"}
              </button>
            </div>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-parchment-muted">
            {!canEmail
              ? "Sign in to get alerts on this device when no Sepra OS tab is open."
              : !canClosed
                ? "This browser can't receive alerts with the site closed."
                : closedOn
                  ? "This device gets reminders with Alert on, even when no tab is open. To send them, each reminder's title and note are stored on the server."
                  : "Get reminders with Alert on as notifications on this device, even when no tab is open. On iPhone, add Sepra OS to your Home Screen first."}
          </p>
        </div>
      )}
      <div>
        <label className="mb-1 flex items-center gap-2 text-sm">
          <Webhook size={14} className="text-gold" /> Webhook URL
        </label>
        <div className="flex gap-2">
          <input
            className="input text-xs"
            placeholder="https://hooks.slack.com/… · ntfy.sh/… · Zapier / n8n"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
          />
          <button
            className="btn-ghost shrink-0 text-xs"
            disabled={!webhookUrl}
            onClick={async () => flash((await sendWebhook(webhookUrl, { id: "test", title: "Test reminder", note: "Webhook wired correctly.", dueAt: new Date().toISOString() })) ? "Test sent to your webhook." : "The webhook didn't answer. Check the address.")}
          >
            <Send size={13} /> Test
          </button>
        </div>
        <p className="mt-1 text-[11px] text-parchment-muted">
          POSTs JSON <code className="text-gold/80">{"{ text, content, reminder }"}</code> — readable by Slack &amp; Discord as-is.
        </p>
      </div>
      <p className="text-[11px] leading-relaxed text-parchment-muted">
        {closedOn ? "Webhooks go off while a Sepra OS tab is open; alerts also arrive with it closed." : "Browser alerts and webhooks go off while a Sepra OS tab is open."}{" "}
        {canEmail ? "Email reminders are sent by the server, so they arrive even with every tab closed." : "Sign in to also get reminders by email when the site is closed."}
      </p>
    </div>
      {toast && <p className="mt-3 font-sans text-[13px] font-semibold text-gold">{toast}</p>}
    </div>
  );
}
