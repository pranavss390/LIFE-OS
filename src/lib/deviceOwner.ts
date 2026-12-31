/**
 * Keeps each account's entries apart on a shared browser. Entries live under plain
 * `lifeos:*` keys, so before a different account opens the app, the last one's are moved
 * aside under its own id, and they come back when that account signs in here again.
 */
import { combineCopies, isEmpty, syncable, withoutTracking } from "@/lib/sync";

const OWNER = "lifeos-device:owner"; // account id the entries on show belong to
const KEPT = "lifeos-kept:"; // lifeos-kept:<account id>|<original key>
/** Everything a person writes or links. The sign-in, this device's alert switch and the Mint's own keys stay put. */
const PERSONAL = ["lifeos:", "lifeos-damaged:", "lifeos-sync:", "lifeos-ai:", "lifeos-gmail:"];

function keysWhere(test: (k: string) => boolean) {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && test(k)) out.push(k);
  }
  return out;
}
const personalKeys = () => keysWhere((k) => PERSONAL.some((p) => k.startsWith(p)));

function lastSynced(): string | undefined {
  try {
    return (JSON.parse(localStorage.getItem("lifeos-sync:meta") ?? "null") as { uid?: string } | null)?.uid;
  } catch {
    return undefined;
  }
}

/** Move entries to new names. Each is removed first, so a full storage has room; if one won't fit, all go back. */
function rename(pairs: [from: string, to: string][]) {
  const done: [from: string, to: string, value: string][] = [];
  for (const [from, to] of pairs) {
    const value = localStorage.getItem(from);
    if (value === null) continue;
    localStorage.removeItem(from);
    done.push([from, to, value]);
    try {
      localStorage.setItem(to, value);
    } catch (e) {
      for (const [, t] of done) localStorage.removeItem(t);
      for (const [f, , v] of done) localStorage.setItem(f, v);
      throw e;
    }
  }
}

/** Call with the signed-in account before anything reads its entries. */
export function claimDevice(uid: string) {
  try {
    // Before this was recorded, the last account to sync here is the best evidence of whose entries these are.
    const owner = localStorage.getItem(OWNER) ?? lastSynced() ?? uid;
    if (owner !== uid)
      withoutTracking(() => {
        rename(personalKeys().map((k) => [k, `${KEPT}${owner}|${k}`]));
        const mine = `${KEPT}${uid}|`;
        rename(keysWhere((k) => k.startsWith(mine)).map((k) => [k, k.slice(mine.length)]));
      });
    localStorage.setItem(OWNER, uid);
  } catch {
    /* storage blocked or full: sync still refuses to upload another account's entries */
  }
}

/** Whose entries they are while someone uses Sepra without an account. */
export const GUEST = "guest";

/**
 * Someone who started without an account has signed in: what they wrote joins the account's entries.
 * Lists are put together item by item; where only one value can stand, the account's own stays.
 */
export function adoptGuest(uid: string) {
  claimDevice(uid);
  const theirs = `${KEPT}${GUEST}|`;
  try {
    if (localStorage.getItem(OWNER) !== uid) return;
    for (const from of keysWhere((k) => k.startsWith(theirs))) {
      const key = from.slice(theirs.length);
      const value = localStorage.getItem(from);
      const own = localStorage.getItem(key);
      if (value !== null && !key.startsWith("lifeos-sync:") && !isEmpty(value)) {
        const next = isEmpty(own) ? value : syncable(key) ? combineCopies(key, value, own!) : own;
        // An ordinary save, so it is marked for upload. If there is no room the copy stays set aside.
        if (next !== null && next !== own) localStorage.setItem(key, next);
      }
      localStorage.removeItem(from);
    }
  } catch {
    /* storage full: what did not fit is still set aside under the guest's name */
  }
}

/** Take the signed-out account's entries off this device. */
export function clearDevice() {
  withoutTracking(() => {
    personalKeys().forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem(OWNER);
  });
}
