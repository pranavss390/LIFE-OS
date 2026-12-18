/**
 * Sepra OS Pro — unlocked with redeem codes the owner hands out.
 *
 * A code is   LOS1.<payload>.<signature>
 *   payload   = base64url(JSON { n: name, e: "YYYY-MM-DD" expiry, i: id, s: issued })
 *   signature = ECDSA P-256 / SHA-256 over the payload text, made with the owner's
 *               private mint key. The app ships only the PUBLIC key, so it can check
 *               codes but never create them. No server involved.
 */
import { PUBLIC_JWK } from "./pro-key";

/** Shown on locked sections. Edit to say how friends reach you. */
export const PRO_CONTACT = "Ask the person who shared Sepra OS with you for a redeem code.";

export const FREE_THEMES = ["old-money"];

export const PRO_PERKS = [
  "Sync across all your devices",
  "Flashcards with spaced repetition",
  "Pomodoro timer & the ledger of hours",
  "Authorities — your citation repository",
  "Reminders by browser alert, email & webhook",
  "Disciplines & body metrics",
  "Mood check-ins & Memento Mori",
  "Four more paper editions",
];

export interface License {
  n: string; // licensee name
  e: string; // last valid day, YYYY-MM-DD (inclusive)
  i: string; // code id
  s: string; // issued, YYYY-MM-DD
}

const CODE_RE = /^LOS1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/;
const ALG = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIG = { name: "ECDSA", hash: "SHA-256" } as const;

export const b64u = {
  enc(bytes: Uint8Array) {
    let s = "";
    bytes.forEach((b) => (s += String.fromCharCode(b)));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  dec(str: string) {
    const s = str.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(s + "===".slice((s.length + 3) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  },
};

export function normaliseCode(raw: string) {
  let c = raw.trim();
  // accept a whole unlock link as well as a bare code
  const at = c.indexOf("#redeem=");
  if (at >= 0) c = decodeURIComponent(c.slice(at + 8));
  return c.replace(/\s+/g, "");
}

export function cryptoAvailable() {
  return typeof crypto !== "undefined" && !!crypto.subtle;
}

export async function verifyCode(raw: string): Promise<License | null> {
  const m = normaliseCode(raw).match(CODE_RE);
  if (!m || !cryptoAvailable()) return null;
  try {
    const key = await crypto.subtle.importKey("jwk", PUBLIC_JWK, ALG, false, ["verify"]);
    const ok = await crypto.subtle.verify(SIG, key, b64u.dec(m[2]), new TextEncoder().encode(m[1]));
    if (!ok) return null;
    const lic = JSON.parse(new TextDecoder().decode(b64u.dec(m[1]))) as License;
    if (typeof lic.n !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(lic.e)) return null;
    return lic;
  } catch {
    return null;
  }
}

/* ── Owner side (mint page) ───────────────────────────── */

export function parseMintKey(raw: string): JsonWebKey | null {
  try {
    const t = raw.trim().split(/\s+/).find((w) => w.startsWith("LOSKEY1."));
    if (!t) return null;
    const { d, x, y } = JSON.parse(new TextDecoder().decode(b64u.dec(t.slice(8))));
    if (!d || !x || !y) return null;
    return { kty: "EC", crv: "P-256", d, x, y };
  } catch {
    return null;
  }
}

/** Does this mint key belong to the public key shipped in this build? */
export function mintKeyMatches(jwk: JsonWebKey) {
  return jwk.x === PUBLIC_JWK.x && jwk.y === PUBLIC_JWK.y;
}

export async function signCode(jwk: JsonWebKey, lic: License) {
  const key = await crypto.subtle.importKey("jwk", jwk, ALG, false, ["sign"]);
  const payload = b64u.enc(new TextEncoder().encode(JSON.stringify(lic)));
  const sig = new Uint8Array(await crypto.subtle.sign(SIG, key, new TextEncoder().encode(payload)));
  return `LOS1.${payload}.${b64u.enc(sig)}`;
}

export function randomId() {
  const a = new Uint8Array(4);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 6).toUpperCase();
}
