"use client";

import { Lock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { sb } from "@/lib/supabase";

/** Owner only: set the code that opens the Privè study room. Stored hashed; nobody can read it back. */
interface UsageRow {
  email: string;
  joins: number;
  last_at: string;
}

export function PriveCode() {
  const [usage, setUsage] = useState<UsageRow[] | null>(null);
  const loadUsage = useCallback(async () => {
    const { data } = await sb().rpc("prive_usage");
    setUsage(((data ?? []) as UsageRow[]).map((r) => ({ ...r, joins: Number(r.joins) })));
  }, []);
  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim();
    if (c.length < 8) return setMsg({ ok: false, text: "Use at least 8 characters." });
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

      <div className="gold-rule my-5" />
      <div className="mb-2 flex items-center justify-between">
        <p className="eyebrow">Who opened Privè · last 30 days</p>
        <button className="text-xs text-gold hover:underline" onClick={() => void loadUsage()}>
          Refresh
        </button>
      </div>
      {usage === null ? (
        <p className="text-sm text-parchment-muted">Loading…</p>
      ) : usage.length === 0 ? (
        <p className="text-sm text-parchment-muted">Nobody has opened it yet.</p>
      ) : (
        <>
          <p className="mb-2 text-sm text-parchment-dim">
            {usage.length} different member{usage.length === 1 ? "" : "s"}, {usage.reduce((n, r) => n + r.joins, 0)} entries.
          </p>
          <ul className="space-y-1.5" aria-label="Privè entries">
            {usage.map((r) => (
              <li key={r.email} className="flex items-center justify-between rounded-lg border border-parchment/[0.08] bg-obsidian-950/30 px-3 py-2 text-sm">
                <span className="min-w-0 truncate">{r.email || "(no email)"}</span>
                <span className="shrink-0 pl-3 text-[11px] text-parchment-muted">
                  {r.joins}× · last {new Date(r.last_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-relaxed text-parchment-muted">To remove someone: end their Pro below (they lose every room), or change the code above so the old one stops working.</p>
        </>
      )}
    </Panel>
  );
}
