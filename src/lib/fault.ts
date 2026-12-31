/**
 * Fault reports. A message can quote what someone wrote, so it is never sent: only the kind of
 * error, the places in our own files, and the section's address, each checked against a strict shape.
 */
export interface Fault {
  kind: string;
  at: string[];
  section: string;
}
const KIND = /^[A-Za-z]{1,40}$/;
const AT = /^[\w.-]{1,90}\.js:\d{1,7}:\d{1,7}$/;
const SECTION = /^[a-z]{0,20}(-[a-z]{1,20})?$/;

export function faultOf(error: unknown, hash: string): Fault | null {
  const e = error as { name?: unknown; stack?: unknown } | null;
  const at = [...String(e?.stack ?? "").matchAll(/\/_next\/static\/[^\s)]*?([\w.-]+\.js:\d+:\d+)/g)].map((m) => m[1]).slice(0, 5);
  if (!at.length) return null; // an extension or another site's script, not ours
  const section = hash.replace(/^#/, "");
  return { kind: typeof e?.name === "string" && KIND.test(e.name) ? e.name : "Error", at, section: SECTION.test(section) ? section : "" };
}

export function readFault(text: string): Fault | null {
  try {
    const f = JSON.parse(text) as Partial<Fault>;
    if (typeof f.kind !== "string" || !KIND.test(f.kind) || typeof f.section !== "string" || !SECTION.test(f.section)) return null;
    if (!Array.isArray(f.at) || !f.at.length || f.at.length > 5 || !f.at.every((x) => typeof x === "string" && AT.test(x))) return null;
    return { kind: f.kind, at: f.at, section: f.section };
  } catch {
    return null;
  }
}

const told = new Set<string>();
/** Send it once, and never more than three in a visit. */
export function reportFault(error: unknown) {
  if (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_SPA === "1" || typeof window === "undefined") return;
  const f = faultOf(error, window.location.hash);
  if (!f || told.size >= 3 || told.has(f.at[0])) return;
  told.add(f.at[0]);
  void fetch("/api/fault", { method: "POST", body: JSON.stringify(f), keepalive: true }).catch(() => {});
}

export function watchFaults() {
  const onError = (e: ErrorEvent) => reportFault(e.error);
  const onReject = (e: PromiseRejectionEvent) => reportFault(e.reason);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onReject);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onReject);
  };
}
