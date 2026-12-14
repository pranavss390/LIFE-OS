"use client";

import { Lock } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { sb } from "@/lib/supabase";

/** Owner only: set the code that opens the Privè study room. Stored hashed; nobody can read it back. */
export function PriveCode() {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim();
    if (c.length < 4) return setMsg({ ok: false, text: "Use at least 4 characters." });
    setBusy(true);
    const { error } = await sb().rpc("set_prive_code", { c });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.message.includes("not allowed") ? "Only owner accounts can change it." : "Couldn't save the code. Try again." });
    setCode("");
    setMsg({ ok: true, text: "Done. The new code works straight away; the old one stops working." });
  };

  return (
    <Panel title="Privè room code" eyebrow="Study rooms" icon={Lock}>
      <p className="mb-3 text-sm text-parchment-dim">Pro members open the Privè study room by typing this code. It is kept scrambled, so it can&apos;t be read back; if you forget it, set a new one.</p>
      <form onSubmit={save} className="flex gap-2">
        <input className="input" aria-label="New Privè code" placeholder="New code" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn-gold shrink-0" disabled={busy} type="submit">
          Change code
        </button>
      </form>
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-gold-light" : "text-oxblood-500"}`}>{msg.text}</p>}
    </Panel>
  );
}
