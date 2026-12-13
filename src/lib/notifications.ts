/**
 * Reminder delivery.
 *
 * Today: browser Notification API (works while a Sepra OS tab is open) and an
 * outbound webhook POST (Slack/Discord/ntfy/Zapier/n8n/your own endpoint).
 *
 * Later: swap `sendPush` for a Service Worker + Web Push subscription so
 * reminders arrive with the tab closed — the call sites won't change.
 */

export type ReminderChannel = "push" | "webhook" | "both";

export interface ReminderPayload {
  id: string;
  title: string;
  note?: string;
  dueAt: string; // ISO
  lead?: number; // minutes before dueAt
}

function dueText(p: ReminderPayload) {
  const at = new Date(p.dueAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (!p.lead) return `Due now · ${at}`;
  const m = p.lead;
  const span = m % 1440 === 0 ? `${m / 1440} day${m === 1440 ? "" : "s"}` : m % 60 === 0 ? `${m / 60} hour${m === 60 ? "" : "s"}` : `${m} min`;
  return `Due in ${span} · ${at}`;
}

export function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export async function requestPushPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  return Notification.requestPermission();
}

export function sendPush(p: ReminderPayload) {
  if (!notificationsSupported() || Notification.permission !== "granted") return false;
  new Notification(`Sepra OS · ${p.title}`, {
    body: p.note ? `${dueText(p)}\n${p.note}` : dueText(p),
    tag: p.id,
  });
  return true;
}

export async function sendWebhook(url: string, p: ReminderPayload) {
  if (!url) return false;
  try {
    // `text` + `content` keys make the same body readable by Slack and Discord.
    const text = `⏰ ${p.title} (${dueText(p)})${p.note ? ` — ${p.note}` : ""}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "life-os", text, content: text, reminder: p }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
