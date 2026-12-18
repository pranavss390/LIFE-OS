/**
 * Reminder delivery.
 *
 * In the browser: an alert shown through the service worker (public/sw.js), which
 * also works on Android where `new Notification()` is not allowed, and an outbound
 * webhook POST (Slack/Discord/ntfy/Zapier/n8n/your own endpoint).
 *
 * With the tab closed: Web Push from the server (src/lib/webpush.ts and
 * supabase/functions/send-push). Both use the reminder id as the tag, so when a
 * tab is open as well the second alert replaces the first instead of doubling it.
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

export async function sendPush(p: ReminderPayload) {
  if (!notificationsSupported() || Notification.permission !== "granted") return false;
  const title = `Sepra OS · ${p.title}`;
  const opts: NotificationOptions = { body: p.note ? `${dueText(p)}\n${p.note}` : dueText(p), tag: p.id, icon: "icon-192.png" };
  try {
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) {
      await reg.showNotification(title, { ...opts, data: { url: "./#command-reminders" } });
      return true;
    }
  } catch {
    /* fall back to a page notification */
  }
  try {
    new Notification(title, opts);
    return true;
  } catch {
    return false;
  }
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
