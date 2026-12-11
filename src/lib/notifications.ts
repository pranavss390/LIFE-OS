/**
 * Reminder delivery.
 *
 * Today: browser Notification API (works while a Life OS tab is open) and an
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
  new Notification(`Life OS · ${p.title}`, {
    body: p.note || "A reminder from your Command Center.",
    tag: p.id,
  });
  return true;
}

export async function sendWebhook(url: string, p: ReminderPayload) {
  if (!url) return false;
  try {
    // `text` + `content` keys make the same body readable by Slack and Discord.
    const text = `⏰ ${p.title}${p.note ? ` — ${p.note}` : ""}`;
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
