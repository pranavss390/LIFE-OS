/**
 * Closed-tab alerts (Web Push).
 *
 * Each device that switches this on subscribes through the service worker
 * (public/sw.js) and stores its push address in `public.push_subscriptions`.
 * Reminders with Alert on are then also copied to `public.reminders`
 * (send_push), and the database timer asks the `send-push` function to deliver
 * them to every subscribed device of the account, even with every tab closed.
 *
 * Needs Supabase (sign-in) and NEXT_PUBLIC_VAPID_PUBLIC_KEY.
 */
import { CLOUD, sb } from "@/lib/supabase";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
/** Device-only flag; outside `lifeos:*` so it is never synced or backed up. */
const FLAG = "lifeos-push:on";

export const PUSH_CONFIGURED = CLOUD && VAPID.length > 0;

export function pushSupported() {
  return PUSH_CONFIGURED && typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** iPhone and iPad only allow Web Push once the site is added to the Home Screen. */
export function needsHomeScreen() {
  if (typeof window === "undefined") return false;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

export function closedPushOn() {
  try {
    return typeof window !== "undefined" && localStorage.getItem(FLAG) === "1";
  } catch {
    return false;
  }
}

export function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  // relative, so it also works when the site lives in a sub-folder
  navigator.serviceWorker.register("sw.js").catch(() => {});
  // Tell it which of the site's files this page used, so the site can open with no connection next time.
  void navigator.serviceWorker.ready.then((reg) => {
    const urls = performance
      .getEntriesByType("resource")
      .map((r) => r.name)
      .filter((u) => u.startsWith(window.location.origin));
    reg.active?.postMessage({ type: "keep", urls });
  });
}

function keyBytes(b64u: string) {
  const s = atob(b64u.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64u.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function save(sub: PushSubscription) {
  const j = sub.toJSON();
  const { error } = await sb()
    .from("push_subscriptions")
    .upsert({ endpoint: sub.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth, user_agent: navigator.userAgent.slice(0, 200) });
  if (error) throw new Error(error.message);
}

/** Subscribes this device. Returns null when done, or a reason it couldn't. */
export async function enableClosedPush(): Promise<string | null> {
  if (!pushSupported()) return "This browser can't receive alerts with the site closed.";
  if (needsHomeScreen()) return "On iPhone and iPad, add Sepra OS to your Home Screen (Share → Add to Home Screen), open it from there, then switch this on.";
  const perm = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (perm !== "granted") return "Notifications are blocked for this site. Allow them in the browser's site settings first.";
  try {
    registerServiceWorker();
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) }));
    await save(sub);
    localStorage.setItem(FLAG, "1");
    return null;
  } catch (e) {
    return `Couldn't switch on closed-tab alerts: ${e instanceof Error ? e.message : String(e)}`;
  }
}

export async function disableClosedPush() {
  try {
    localStorage.removeItem(FLAG);
  } catch {
    /* ignore */
  }
  if (!("serviceWorker" in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await sb().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe().catch(() => {});
}

/**
 * On each visit while switched on: make sure the account still holds this
 * device's current push address (browsers can rotate it, and the person may
 * have signed in with another email).
 */
export async function refreshClosedPush() {
  if (!closedPushOn() || !pushSupported() || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) }));
    await save(sub);
  } catch {
    /* try again next visit */
  }
}

/** Asks the server to push a test alert to every subscribed device of this account. */
export async function sendTestPush(): Promise<string> {
  const { data, error } = await sb().functions.invoke("send-push", { body: { test: true } });
  if (error) return `Test failed: ${error.message}`;
  const n = (data as { sent?: number } | null)?.sent ?? 0;
  return n ? `Test sent to ${n} device${n === 1 ? "" : "s"}. Close the tab to see it arrive with the site closed.` : "No subscribed devices found for this account.";
}
