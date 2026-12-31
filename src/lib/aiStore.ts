/** Storage and checks shared by the assistant's tools. */
import { readSaved, saveRaw } from "@/lib/shape";

const P = "lifeos:";

export function get<T>(key: string, seed: T): T {
  try {
    return readSaved(key, localStorage.getItem(P + key), seed) ?? seed;
  } catch {
    return seed;
  }
}
/** Save, and tell any open page showing this data to update. */
export function put(key: string, value: unknown) {
  const full = P + key;
  const raw = JSON.stringify(value);
  if (!saveRaw(full, raw)) throw new Error("This device's storage is full, so nothing was saved.");
  window.dispatchEvent(new CustomEvent("lifeos-storage", { detail: { key: full, raw } }));
}

export interface ToolCtx {
  isPro: boolean;
  canEmail: boolean;
  /** Asks the user before anything is deleted; false means leave it. */
  confirm: (question: string) => boolean | Promise<boolean>;
}
export interface ToolResult {
  /** what the model is told */
  result: string;
  /** one line shown to the user, when something changed */
  done?: string;
}

export const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
export const validDay = (s: unknown): s is string => typeof s === "string" && YMD.test(s) && !isNaN(Date.parse(s + "T00:00:00"));
export const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");
