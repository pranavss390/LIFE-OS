"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ClipboardCopy, KeyRound, Link2, Lock, Stamp, Trash2, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { mintKeyMatches, parseMintKey, randomId, signCode, type License } from "@/lib/pro";
import { cn, dayKey } from "@/lib/utils";
import { fmt } from "./Pro";

/**
 * Owner-only page (open yourdomain.com/#mint). Not linked anywhere in the app.
 * The mint key and the ledger are stored under "lifeos-owner:", outside the
 * "lifeos:" namespace, so they never end up in a user's backup file.
 */
const KEY_STORE = "lifeos-owner:mint-key";
const LEDGER_STORE = "lifeos-owner:ledger";

interface Issued extends License {
  code: string;
}

function addMonths(months: number) {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return dayKey(d);
}

function readLS<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function Mint() {
  const [keyText, setKeyText] = useState("");
  const [remember, setRemember] = useState(true);
  const [jwk, setJwk] = useState<JsonWebKey | null>(null);
  const [keyError, setKeyError] = useState("");
  const [name, setName] = useState("");
  const [months, setMonths] = useState<number | "custom">(1);
  const [until, setUntil] = useState("");
  const [issued, setIssued] = useState<Issued | null>(null);
  const [ledger, setLedger] = useState<Issued[]>([]);
  const [copied, setCopied] = useState("");
  const [today, setToday] = useState("");

  useEffect(() => {
    setToday(dayKey());
    setUntil(addMonths(1));
    setLedger(readLS<Issued[]>(LEDGER_STORE, []));
    const saved = readLS<string>(KEY_STORE, "");
    if (saved) unlock(saved, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveLedger = (l: Issued[]) => {
    setLedger(l);
    try {
      localStorage.setItem(LEDGER_STORE, JSON.stringify(l));
    } catch {}
  };

  function unlock(text: string, silent = false) {
    const k = parseMintKey(text);
    if (!k) return silent ? undefined : setKeyError("That isn't a mint key. It starts with LOSKEY1.");
    if (!mintKeyMatches(k)) return silent ? undefined : setKeyError("This key belongs to a different build of Sepra OS — codes from it won't work here.");
    setJwk(k);
    setKeyError("");
    if (remember) {
      try {
        localStorage.setItem(KEY_STORE, JSON.stringify(text.trim()));
      } catch {}
    }
  }

  const forget = () => {
    try {
      localStorage.removeItem(KEY_STORE);
    } catch {}
    setJwk(null);
    setKeyText("");
  };

  const expiry = months === "custom" ? until : addMonths(months);

  const mint = async () => {
    if (!jwk || !name.trim() || !expiry) return;
    const lic: License = { n: name.trim().slice(0, 40), e: expiry, i: randomId(), s: dayKey() };
    const code = await signCode(jwk, lic);
    const rec = { ...lic, code };
    setIssued(rec);
    saveLedger([rec, ...ledger]);
  };

  const link = (code: string) => `${window.location.origin}${window.location.pathname}#redeem=${code}`;
  const message = (r: Issued) =>
    `Hi ${r.n}! Here's your Sepra OS Pro pass — valid until ${fmt(r.e)}.\n\nTap to unlock: ${link(r.code)}\n\nOr paste this code in the app (Unlock Pro):\n${r.code}`;

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(""), 1600);
    } catch {}
  };

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-8">
        <p className="eyebrow mb-2">Owner only</p>
        <h1 className="font-display text-4xl md:text-5xl">The Mint</h1>
        <p className="mt-2 max-w-2xl font-serif text-lg italic text-parchment-dim">
          Strike a Pro pass for a friend who&apos;s paid. Each code carries their name and the last day it&apos;s good for, and can&apos;t be forged
          without your key.
        </p>
        <div className="gold-rule mt-6" />
      </header>

      {!jwk ? (
        <Panel title="Unlock the Mint" eyebrow="Your private key" icon={Lock} tone="oxblood" className="mx-auto max-w-xl">
          <p className="mb-3 text-sm text-parchment-dim">
            Paste the mint key from your <span className="font-mono text-gold-light">mint-key.txt</span> file. It stays on this device only.
          </p>
          <textarea
            className="input min-h-[90px] resize-none break-all font-mono text-xs"
            placeholder="LOSKEY1.…"
            value={keyText}
            onChange={(e) => setKeyText(e.target.value)}
            aria-label="Mint key"
          />
          <label className="mt-3 flex items-center gap-2 text-sm text-parchment-dim">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-gold" />
            Remember on this device (only do this on your own phone or computer)
          </label>
          {keyError && <p className="mt-2 text-sm text-oxblood-500">{keyError}</p>}
          <button className="btn-gold mt-4 w-full" onClick={() => unlock(keyText)} disabled={!keyText.trim()}>
            <KeyRound size={15} /> Open the Mint
          </button>
        </Panel>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.1fr]">
          <div className="space-y-6">
            <Panel
              title="Strike a Pass"
              eyebrow="New redeem code"
              icon={Stamp}
              action={
                <button className="btn-ghost text-xs" onClick={forget}>
                  Lock mint
                </button>
              }
            >
              <label className="block">
                <span className="eyebrow">Friend&apos;s name</span>
                <input className="input mt-1" placeholder="e.g. Sam" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
              </label>
              <p className="eyebrow mb-1.5 mt-4">They&apos;ve paid for</p>
              <div className="flex flex-wrap gap-1.5">
                {([1, 3, 6, 12, "custom"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMonths(m)}
                    className={cn("chip px-3 py-1.5", months === m ? "border-gold bg-gold/15 text-gold-light" : "border-parchment/10 text-parchment-muted hover:text-parchment")}
                  >
                    {m === "custom" ? "Pick a date" : m === 12 ? "1 year" : `${m} month${m > 1 ? "s" : ""}`}
                  </button>
                ))}
              </div>
              {months === "custom" && <input type="date" className="input mt-2" min={today} value={until} onChange={(e) => setUntil(e.target.value)} />}
              <p className="mt-3 text-sm text-parchment-dim">
                Valid through <span className="text-gold-light">{expiry ? fmt(expiry) : "—"}</span>
              </p>
              <button className="btn-gold mt-4 w-full" onClick={mint} disabled={!name.trim() || !expiry}>
                <Stamp size={15} /> Strike code
              </button>
            </Panel>

            <AnimatePresence>
              {issued && (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <Panel title={`For ${issued.n}`} eyebrow={`Valid until ${fmt(issued.e)}`} icon={Check} tone="green">
                    <p className="break-all rounded-lg border border-parchment/[0.14] bg-obsidian-950/60 p-3 font-mono text-[11px] leading-relaxed text-gold-light">{issued.code}</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      <button className="btn-gold" onClick={() => copy(message(issued), "msg")}>
                        {copied === "msg" ? <Check size={14} /> : <ClipboardCopy size={14} />} Message
                      </button>
                      <button className="btn-ghost border-parchment/[0.14]" onClick={() => copy(link(issued.code), "link")}>
                        {copied === "link" ? <Check size={14} /> : <Link2 size={14} />} Link
                      </button>
                      <button className="btn-ghost border-parchment/[0.14]" onClick={() => copy(issued.code, "code")}>
                        {copied === "code" ? <Check size={14} /> : <ClipboardCopy size={14} />} Code
                      </button>
                    </div>
                    <p className="mt-2 text-[11px] text-parchment-muted">“Message” copies a ready-to-send text with the unlock link and the code.</p>
                  </Panel>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <Panel title="The Ledger" eyebrow={`${ledger.length} ${ledger.length === 1 ? "pass" : "passes"} issued`} icon={Users} delay={0.05}>
            {ledger.length === 0 ? (
              <Empty>No passes struck yet.</Empty>
            ) : (
              <ul className="space-y-2">
                {ledger.map((r) => {
                  const active = r.e >= today;
                  return (
                    <li key={r.i + r.s} className="group rounded-lg border border-parchment/[0.08] bg-obsidian-950/30 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-lg">{r.n}</span>
                        <span className={cn("chip", active ? "border-racing-500/60 text-racing-500" : "border-oxblood-500/50 text-oxblood-500")}>
                          {active ? "Active" : "Ended"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-parchment-muted">
                        <span className="tabular">
                          until {fmt(r.e)} · issued {r.s} · {r.i}
                        </span>
                        <span className="flex opacity-60 transition group-hover:opacity-100">
                          <button className="icon-btn h-7 w-7" title="Copy message again" aria-label="Copy message" onClick={() => copy(message(r), r.i)}>
                            {copied === r.i ? <Check size={13} /> : <ClipboardCopy size={13} />}
                          </button>
                          <button className="icon-btn h-7 w-7" title="Remove from ledger" aria-label="Remove from ledger" onClick={() => saveLedger(ledger.filter((x) => x !== r))}>
                            <Trash2 size={13} />
                          </button>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-4 text-[11px] leading-relaxed text-parchment-muted">
              The ledger is a private note on this device to track who has paid. Removing an entry doesn&apos;t cancel a code — codes simply stop working
              after their date.
            </p>
          </Panel>
        </div>
      )}
    </div>
  );
}
