// Creates the key pair that signs closed-tab alerts (Web Push, VAPID).
//   VAPID_KEYS                     → secret of the send-push Edge Function (private: keep it out of the repo)
//   NEXT_PUBLIC_VAPID_PUBLIC_KEY   → app setting in Vercel / .env.local (public)
// Both are also saved to secrets/vapid.json. Running this again means every device has to switch
// closed-tab alerts off and on again, so make the pair once and keep it.
import { mkdirSync, writeFileSync } from "node:fs";

const { subtle } = globalThis.crypto;
const kp = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const keys = { publicKey: await subtle.exportKey("jwk", kp.publicKey), privateKey: await subtle.exportKey("jwk", kp.privateKey) };
const publicKey = Buffer.from(await subtle.exportKey("raw", kp.publicKey)).toString("base64url");

mkdirSync("secrets", { recursive: true });
writeFileSync("secrets/vapid.json", JSON.stringify({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey, VAPID_KEYS: keys }, null, 2) + "\n");

console.log("Saved to secrets/vapid.json (never commit it).\n");
console.log("1) App setting (Vercel → Environment Variables, and .env.local):");
console.log(`   NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}\n`);
console.log("2) Edge Function secret (one line):");
console.log(`   supabase secrets set VAPID_KEYS='${JSON.stringify(keys)}'`);
