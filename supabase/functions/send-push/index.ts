// Delivers closed-tab alerts (Web Push) to every device an account has subscribed.
//
// Two callers:
//   - the database timer (send_due_reminders in reminders.sql), with header x-push-secret = PUSH_SECRET and
//     a body { email, title, body, tag, url };
//   - a signed-in user pressing "Test" in Reminders, with their own login token and { test: true }:
//     a fixed test message goes to their own devices only.
//
// Secrets: VAPID_KEYS (JSON printed by scripts/generate-vapid-keys.mjs), VAPID_SUBJECT (mailto:you@example.com),
// PUSH_SECRET (same value as the Vault secret 'push_secret'). Deploy with --no-verify-jwt: this function checks
// callers itself.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Newer projects only have the new-style secret keys; older ones have the legacy service-role key.
function serviceKey() {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return keys.default ?? Object.values(keys)[0];
  } catch {
    return undefined;
  }
}
const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey()!, { auth: { persistSession: false } });

let server: Promise<webpush.ApplicationServer> | null = null;
function appServer() {
  server ??= (async () => {
    const vapidKeys = await webpush.importVapidKeys(JSON.parse(Deno.env.get("VAPID_KEYS") ?? "null"), { extractable: false });
    return webpush.ApplicationServer.new({ contactInformation: Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com", vapidKeys });
  })();
  return server;
}

/** Constant-time string compare for the shared secret. */
function same(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

type Message = { title: string; body: string; tag?: string; url?: string };

async function deliver(email: string, msg: Message) {
  const { data: subs, error } = await admin.from("push_subscriptions").select("endpoint, p256dh, auth").eq("email", email.toLowerCase());
  if (error) throw new Error(error.message);
  const as = await appServer();
  let sent = 0;
  const gone: string[] = [];
  const used: string[] = [];
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await as.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }).pushTextMessage(JSON.stringify(msg), {
          urgency: webpush.Urgency.High,
          ttl: 60 * 60 * 6, // an alert more than six hours late isn't worth showing
          // no `topic`: it is limited to 32 URL-safe characters, and `tag` already merges duplicates on the device
        });
        sent++;
        used.push(s.endpoint);
      } catch (e) {
        // 404 / 410: the browser dropped this subscription, so forget it
        if (e instanceof webpush.PushMessageError && (e.isGone() || e.response.status === 404)) gone.push(s.endpoint);
        else console.error("push failed", s.endpoint.slice(0, 40), String(e));
      }
    }),
  );
  if (gone.length) await admin.from("push_subscriptions").delete().in("endpoint", gone);
  if (used.length) await admin.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).in("endpoint", used);
  return { sent, removed: gone.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "POST only" });
  try {
    const body = await req.json().catch(() => ({}));
    const secret = Deno.env.get("PUSH_SECRET") ?? "";

    // The database timer
    if (same(req.headers.get("x-push-secret") ?? "", secret)) {
      if (typeof body.email !== "string" || typeof body.title !== "string") return json(400, { error: "need email and title" });
      return json(200, await deliver(body.email, { title: body.title, body: String(body.body ?? ""), tag: body.tag ? String(body.tag) : undefined, url: body.url ? String(body.url) : undefined }));
    }

    // A signed-in user asking for a test on their own devices
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data } = token ? await admin.auth.getUser(token) : { data: { user: null } };
    const email = data.user?.email;
    if (!email) return json(401, { error: "sign in first" });
    if (body.test !== true) return json(400, { error: "only test messages can be sent this way" });
    return json(200, await deliver(email, { title: "Sepra OS · Test alert", body: "Closed-tab alerts work on this device.", tag: "sepra-test", url: "./#command-reminders" }));
  } catch (e) {
    console.error(e);
    return json(500, { error: e instanceof Error ? e.message : String(e) });
  }
});
