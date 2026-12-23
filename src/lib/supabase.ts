/**
 * Optional Supabase connection for email sign-in and account-based Pro.
 * Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to switch it on;
 * without them Sepra OS runs fully offline as before.
 * Only the sign-in session and the Pro pass live in Supabase — journals, tasks
 * and everything else a user writes stay in their own browser.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** Where the login library keeps the sign-in on this device. */
export const AUTH_KEY = "lifeos-auth";

export const CLOUD = Boolean(URL && KEY);

let client: SupabaseClient | null = null;

export function sb(): SupabaseClient {
  if (!CLOUD) throw new Error("Supabase is not configured");
  if (!client)
    client = createClient(URL!, KEY!, {
      auth: {
        // tokens come back in the URL hash, so a login link works in any browser
        flowType: "implicit",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: AUTH_KEY,
      },
    });
  return client;
}

export interface Pass {
  email: string;
  name: string;
  ends_on: string; // YYYY-MM-DD, last valid day
  code: string | null;
  granted_at: string;
  revoked: boolean;
}

export interface CodeRow {
  code: string;
  name: string;
  ends_on: string;
  created_at: string;
  claimed_by: string | null;
  claimed_at: string | null;
}

/** Short, readable single-use code: LOS-XXXX-XXXX (no 0/O/1/I). */
export function newCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = crypto.getRandomValues(new Uint8Array(8));
  const s = Array.from(b, (x) => A[x % A.length]).join("");
  return `LOS-${s.slice(0, 4)}-${s.slice(4)}`;
}

export function cleanCloudCode(raw: string) {
  let c = raw.trim();
  const at = c.indexOf("#redeem=");
  if (at >= 0) c = decodeURIComponent(c.slice(at + 8));
  return c.replace(/\s+/g, "").toUpperCase();
}

export function redeemError(msg: string) {
  if (msg.includes("code_used")) return "That code has already been used by another account.";
  if (msg.includes("code_ended")) return "That code has ended. Ask for a renewal code.";
  if (msg.includes("not_signed_in")) return "Please sign in again, then redeem.";
  if (msg.includes("code_invalid")) return "That code isn't valid. Check it was copied in full.";
  return "Couldn't reach the server. Check your connection and try again.";
}
