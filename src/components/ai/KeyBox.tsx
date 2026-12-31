"use client";

import { ExternalLink, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { AiError } from "@/lib/ai";

/** Paste-a-key form shared by the assistant and the FIRAC maker. */
export function KeyBox({
  intro,
  steps,
  link,
  test,
  onSave,
  note,
}: {
  intro: React.ReactNode;
  steps: string[];
  link: { href: string; label: string };
  /** checks the key; throws AiError when it's wrong */
  test: (key: string) => Promise<unknown>;
  onSave: (key: string) => void;
  note?: React.ReactNode;
}) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const k = key.trim();
    if (!k) return;
    setBusy(true);
    setError("");
    try {
      await test(k);
      onSave(k);
      setKey("");
    } catch (err) {
      setError(err instanceof AiError || err instanceof Error ? err.message : "That key didn't work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="text-sm text-parchment-dim">{intro}</div>
      <ol className="font-sans list-decimal space-y-1 pl-5 text-xs leading-relaxed text-parchment-muted">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <a href={link.href} target="_blank" rel="noopener noreferrer" className="font-sans btn-ghost w-full justify-center text-xs">
        <ExternalLink size={13} /> Get a free key: {link.label}
      </a>
      <label className="block">
        <span className="eyebrow">Paste your key</span>
        <div className="relative mt-1">
          <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gold/70" />
          <input
            className="input pl-9 font-mono text-xs"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setError("");
            }}
            aria-label="API key"
          />
        </div>
      </label>
      {error && <p className="font-sans px-3 py-2 text-xs text-oxblood-500 bg-obsidian-700/70">{error}</p>}
      <button className="btn-gold w-full" disabled={busy || !key.trim()}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Save and check
      </button>
      <p className="font-sans text-[13px] leading-relaxed text-parchment-muted">
        {note ?? "Your key is kept in this browser and, with Pro sync, on your other signed-in devices. It isn't put in backup files. What you send goes straight to the AI service. Free tiers may let the provider use it to improve their products, so don't send anything confidential."}
      </p>
    </form>
  );
}
