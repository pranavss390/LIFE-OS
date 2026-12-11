"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellRing, Check, Link2, Repeat, Send, Settings2, Trash2, Webhook } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { Segmented } from "@/components/ui/Segmented";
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

interface Reminder {
  id: string;
  title: string;
  note: string;
  dueAt: string; // ISO
  channel: ReminderChannel;
  repeat: "none" | "daily" | "weekly";
  fired: boolean;
  lastResult?: string;
}

function inMinutes(m: number) {
  return new Date(Date.now() + m * 60_000).toISOString();
}

/** ISO → value for <input type="datetime-local"> (local time, no seconds) */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

export function Reminders() {
  const [reminders, setReminders, { hydrated }] = useLocalStorage<Reminder[]>("reminders", []);
  const [webhookUrl, setWebhookUrl] = useLocalStorage<string>("webhook-url", "");
  const [permission, setPermission] = useState<string>("default");
  const [showSettings, setShowSettings] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    title: "",
    note: "",
    when: "",
    channel: "push" as ReminderChannel,
    repeat: "none" as Reminder["repeat"],
  });

  useEffect(() => {
    setPermission(notificationsSupported() ? Notification.permission : "unsupported");
    setDraft((d) => ({ ...d, when: toLocalInput(inMinutes(30)) }));
  }, []);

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

  const deliver = async (r: Pick<Reminder, "id" | "title" | "note" | "dueAt" | "channel">) => {
    const p: ReminderPayload = { id: r.id, title: r.title, note: r.note, dueAt: r.dueAt };
    const results: string[] = [];
    if (r.channel !== "webhook") results.push(sendPush(p) ? "push ✓" : "push ✗");
    if (r.channel !== "push") results.push((await sendWebhook(webhookUrl, p)) ? "webhook ✓" : "webhook ✗");
    flash(`${r.title} — ${results.join(" · ")}`);
    return results.join(" · ");
  };

  // Scheduler: checks every 15s while any Life OS tab is open
  const remindersRef = useRef(reminders);
  remindersRef.current = reminders;
  const deliverRef = useRef(deliver);
  deliverRef.current = deliver;

  useEffect(() => {
    if (!hydrated) return;
    const tick = async () => {
      const now = Date.now();
      const due = remindersRef.current.filter((r) => !r.fired && new Date(r.dueAt).getTime() <= now);
      for (const r of due) {
        const result = await deliverRef.current(r);
        setReminders((all) =>
          all.map((x) => {
            if (x.id !== r.id) return x;
            if (x.repeat === "none") return { ...x, fired: true, lastResult: result };
            const next = new Date(x.dueAt);
            const step = x.repeat === "daily" ? 1 : 7;
            while (next.getTime() <= Date.now()) next.setDate(next.getDate() + step);
            return { ...x, dueAt: next.toISOString(), lastResult: result };
          }),
        );
      }
    };
    void tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, [hydrated, setReminders]);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim() || !draft.when) return;
    setReminders((all) => [
      ...all,
      {
        id: uid(),
        title: draft.title.trim(),
        note: draft.note.trim(),
        dueAt: new Date(draft.when).toISOString(),
        channel: draft.channel,
        repeat: draft.repeat,
        fired: false,
      },
    ]);
    setDraft((d) => ({ ...d, title: "", note: "" }));
  };

  const sorted = [...reminders].sort((a, b) => Number(a.fired) - Number(b.fired) || a.dueAt.localeCompare(b.dueAt));

  return (
    <Panel
      title="Reminders"
      eyebrow="Push · Webhook"
      icon={BellRing}
      delay={0.15}
      tone="oxblood"
      action={
        <button className={cn("icon-btn", showSettings && "text-gold")} onClick={() => setShowSettings((s) => !s)} aria-label="Delivery settings">
          <Settings2 size={16} />
        </button>
      }
    >
      <AnimatePresence initial={false}>
        {showSettings && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mb-4 space-y-3 rounded-xl border border-gold/15 bg-obsidian-950/50 p-3">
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
                    onClick={() => deliver({ id: "test", title: "Test reminder", note: "Webhook wired correctly.", dueAt: new Date().toISOString(), channel: "webhook" })}
                  >
                    <Send size={13} /> Test
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-parchment-muted">
                  POSTs JSON <code className="text-gold/80">{"{ text, content, reminder }"}</code> — readable by Slack &amp; Discord as-is.
                </p>
              </div>
              <p className="text-[11px] leading-relaxed text-parchment-muted">
                Reminders fire while a Life OS tab is open. Closed-tab push needs a service worker + server — wired for that next.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={add} className="mb-4 space-y-2">
        <input className="input" placeholder="Remind me to…" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input type="datetime-local" className="input" value={draft.when} onChange={(e) => setDraft({ ...draft, when: e.target.value })} />
          <select className="input" value={draft.repeat} onChange={(e) => setDraft({ ...draft, repeat: e.target.value as Reminder["repeat"] })}>
            <option value="none">Once</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Segmented
            value={draft.channel}
            onChange={(channel) => setDraft({ ...draft, channel })}
            options={[
              { value: "push", label: "Push" },
              { value: "webhook", label: "Webhook" },
              { value: "both", label: "Both" },
            ]}
          />
          <button type="submit" className="btn-oxblood">
            Set
          </button>
        </div>
      </form>

      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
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
                className={cn("group flex items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-white/[0.02]", r.fired && "opacity-50")}
              >
                <span className="mt-0.5 text-gold/70">
                  {r.fired ? <Check size={14} /> : r.channel === "push" ? <Bell size={14} /> : <Link2 size={14} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{r.title}</p>
                  <p className="flex items-center gap-1 text-[11px] tabular text-parchment-muted" suppressHydrationWarning>
                    {new Date(r.dueAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}
                    {r.repeat !== "none" && (
                      <>
                        <Repeat size={10} className="ml-1" /> {r.repeat}
                      </>
                    )}
                    {r.lastResult && <span className="ml-1 text-gold/60">· {r.lastResult}</span>}
                  </p>
                </div>
                <button
                  className="icon-btn h-6 w-6 opacity-0 group-hover:opacity-100"
                  aria-label="Fire now"
                  title="Fire now"
                  onClick={() => deliver(r)}
                >
                  <Send size={12} />
                </button>
                <button
                  className="icon-btn h-6 w-6 opacity-0 group-hover:opacity-100"
                  aria-label="Delete reminder"
                  onClick={() => setReminders((all) => all.filter((x) => x.id !== r.id))}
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
