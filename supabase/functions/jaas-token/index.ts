// Issues a short-lived 8x8 JaaS pass for the members-only "Privè" room.
// The caller must be a signed-in Pro member who sends the right room code; the code is checked in the
// database (check_prive_code), never here. The signing key lives in this function's secrets.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const b64u = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  let s = "";
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function sign(payload: Record<string, unknown>, kid: string, pem: string) {
  const der = Uint8Array.from(atob(pem.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT", kid }));
  const body = b64u(JSON.stringify(payload));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64u(sig)}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return json(401, { error: "sign_in" });
    const { code, name } = await req.json();
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data, error } = await sb.rpc("check_prive_code", { c: String(code ?? "") });
    if (error) return json(error.message.includes("too_many") ? 429 : 400, { error: error.message.includes("too_many") ? "too_many" : "failed" });
    if (data !== true) return json(403, { error: "wrong_code" });

    const appId = Deno.env.get("JAAS_APP_ID")!;
    const kid = Deno.env.get("JAAS_KID")!;
    const pem = Deno.env.get("JAAS_PRIVATE_KEY")!;
    const room = Deno.env.get("JAAS_ROOM") ?? "SepraPrive";
    const now = Math.floor(Date.now() / 1000);
    const token = await sign(
      {
        aud: "jitsi",
        iss: "chat",
        sub: appId,
        room,
        nbf: now - 10,
        exp: now + 3 * 3600,
        context: { user: { name: String(name ?? "Member").slice(0, 30), moderator: "false" }, features: { recording: "false", livestreaming: "false", transcription: "false" } },
      },
      kid,
      pem,
    );
    return json(200, { token, appId, room });
  } catch (_e) {
    return json(500, { error: "failed" });
  }
});
