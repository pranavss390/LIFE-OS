"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Ban, Check, ClipboardCopy, Crown, Link2, Loader2, Mail, RefreshCw, RotateCcw, Stamp, Ticket, Trash2, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { PriveCode } from "./PriveCode";
import { Empty } from "@/components/ui/Empty";
import { useAuth } from "@/components/auth/Auth";
import { newCode, sb, type CodeRow, type Pass } from "@/lib/supabase";
import { ask } from "@/components/ui/Feedback";
import { cn, dayKey } from "@/lib/utils";
import { fmt } from "./Pro";

/**
 * Owner page when accounts are on (yourdomain.com/#mint).
 * Only emails listed in the Supabase `admins` table can use it; the database
 * enforces that, this page just hides the controls from everyone else.
 */

function addMonths(months: number, from = dayKey()) {
  const [y, m, d] = from.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setMonth(dt.getMonth() + months);
  return dayKey(dt);
}

function Duration({ months, setMonths, until, setUntil }: { months: number | "custom"; setMonths: (m: number | "custom") => void; until: string; setUntil: (d: string) => void }) {
  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {([1, 3, 6, 12, "custom"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMonths(m)}
            className={cn("chip px-3 py-1.5", months === m ? "border-gold bg-gold/15 text-gold-light" : "border-parchment/10 text-parchment-muted hover:text-parchment")}
          >
            {m === "custom" ? "Pick a date" : m === 12 ? "1 year" : `${m} month${m > 1 ? "s" : ""}`}
          </button>
        ))}
      </div>
      {months === "custom" && <input type="date" className="input mt-2" min={dayKey()} value={until} onChange={(e) => setUntil(e.target.value)} />}
    </>
  );
}

export function Members() {
  const { isAdmin, email: me } = useAuth();
  const [tab, setTab] = useState<"code" | "email">("code");
  const [name, setName] = useState("");
  const [friendEmail, setFriendEmail] = useState("");
  const [months, setMonths] = useState<number | "custom">(1);
  const [until, setUntil] = useState(addMonths(1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issued, setIssued] = useState<CodeRow | null>(null);
  const [granted, setGranted] = useState("");
  const [passes, setPasses] = useState<Pass[]>([]);
  const [codes, setCodes] = useState<CodeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState("");
  const today = dayKey();
  const endsOn = months === "custom" ? until : addMonths(months);

  const load = useCallback(async () => {
    setLoading(true);
    const [p, c] = await Promise.all([
      sb().from("pro_passes").select("*").order("ends_on", { ascending: false }),
      sb().from("pro_codes").select("*").order("created_at", { ascending: false }),
    ]);
    setPasses((p.data as Pass[]) ?? []);
    setCodes((c.data as CodeRow[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(""), 1600);
    } catch {}
  };
  const link = (code: string) => `${window.location.origin}${window.location.pathname}#redeem=${code}`;
  const message = (r: CodeRow) =>
    `Hi ${r.name}! Here's your Sepra OS Pro pass, valid until ${fmt(r.ends_on)}.\n\nTap to unlock: ${link(r.code)}\n\nSign in with your email, and if asked, enter this code: ${r.code}\n(It works once, for one account.)`;

  const makeCode = async () => {
    if (!name.trim() || !endsOn) return;
    setBusy(true);
    setError("");
    const row = { code: newCode(), name: name.trim().slice(0, 40), ends_on: endsOn };
    const { data, error } = await sb().from("pro_codes").insert(row).select().single();
    setBusy(false);
    if (error) return setError(error.message);
    setIssued(data as CodeRow);
    setName("");
    void load();
  };

  const grant = async () => {
    const e = friendEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return setError("Enter a valid email address.");
    setBusy(true);
    setError("");
    const { error } = await sb()
      .from("pro_passes")
      .upsert({ email: e, name: name.trim().slice(0, 40), ends_on: endsOn, code: null, revoked: false }, { onConflict: "email" });
    setBusy(false);
    if (error) return setError(error.message);
    setGranted(`${e} has Pro until ${fmt(endsOn)}. They'll see it next time they open Sepra OS.`);
    setFriendEmail("");
    setName("");
    void load();
  };

  const update = async (p: Pass, patch: Partial<Pass>) => {
    const { error } = await sb().from("pro_passes").update(patch).eq("email", p.email);
    if (error) setError(error.message);
    void load();
  };

  const deleteCode = async (c: CodeRow) => {
    if (!(await ask("Delete this unused code?", `${c.code}, for ${c.name}.`))) return;
    await sb().from("pro_codes").delete().eq("code", c.code);
    void load();
  };

  if (!isAdmin)
    return (
      <div className="mx-auto max-w-xl">
        <Panel title="Owners only" eyebrow="The Mint" icon={Ban} tone="oxblood">
          <p className="text-sm text-parchment-dim">
            You&apos;re signed in as <span className="text-gold-light">{me}</span>, which isn&apos;t an owner account.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-parchment-muted">
            If this is your site: in Supabase, open the SQL Editor and run{" "}
            <code className="rounded bg-obsidian-950/70 px-1 py-0.5 text-gold-light">insert into public.admins (email) values (&apos;{me}&apos;);</code> then reload this page.
          </p>
        </Panel>
      </div>
    );

  const unclaimed = codes.filter((c) => !c.claimed_by);

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-8">
        <p className="eyebrow mb-2">Owner only</p>
        <h1 className="font-display text-4xl md:text-5xl">The Mint</h1>
        <p className="mt-2 max-w-2xl font-serif text-lg italic text-parchment-dim">
          Pro belongs to an account. Send a single-use code, or grant it straight to a friend&apos;s email, then extend or end it here.
        </p>
        <div className="gold-rule mt-6" />
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.15fr]">
        <div className="space-y-6">
          <PriveCode />
          <Panel title="Give Pro" eyebrow="New pass" icon={Stamp}>
            <div className="mb-4 grid grid-cols-2 gap-1 border border-parchment/10 p-1 text-sm">
              {(
                [
                  ["code", "Make a code", Ticket],
                  ["email", "Grant to email", Mail],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  onClick={() => {
                    setTab(id);
                    setError("");
                  }}
                  className={cn("flex items-center justify-center gap-1.5 py-1.5 transition", tab === id ? "bg-gold/15 text-gold-light" : "text-parchment-muted hover:text-parchment")}
                >
                  <Icon size={14} /> {label}
                </button>
              ))}
            </div>

            {tab === "email" && (
              <label className="mb-3 block">
                <span className="eyebrow">Friend&apos;s email</span>
                <input className="input mt-1" type="email" placeholder="friend@example.com" value={friendEmail} onChange={(e) => setFriendEmail(e.target.value)} />
              </label>
            )}
            <label className="block">
              <span className="eyebrow">Friend&apos;s name</span>
              <input className="input mt-1" placeholder="e.g. Sam" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
            </label>
            <p className="eyebrow mb-1.5 mt-4">They&apos;ve paid for</p>
            <Duration months={months} setMonths={setMonths} until={until} setUntil={setUntil} />
            <p className="mt-3 text-sm text-parchment-dim">
              Valid through <span className="text-gold-light">{endsOn ? fmt(endsOn) : "—"}</span>
            </p>
            {tab === "code" ? (
              <button className="btn-gold mt-4 w-full" onClick={makeCode} disabled={busy || !name.trim() || !endsOn}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Ticket size={15} />} Make code
              </button>
            ) : (
              <button className="btn-gold mt-4 w-full" onClick={grant} disabled={busy || !friendEmail.trim() || !endsOn}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Crown size={15} />} Grant Pro
              </button>
            )}
            {error && <p className="mt-3 text-sm text-oxblood-500">{error}</p>}
            {tab === "email" && granted && <p className="mt-3 rounded-lg border border-racing-500/40 px-3 py-2 text-sm text-racing-500">{granted}</p>}
          </Panel>

          <AnimatePresence>
            {issued && tab === "code" && (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <Panel title={`For ${issued.name}`} eyebrow={`Valid until ${fmt(issued.ends_on)}`} icon={Check} tone="green">
                  <p className="rounded-lg border border-parchment/[0.14] bg-obsidian-950/60 p-3 text-center font-mono text-2xl tracking-widest text-gold-light">{issued.code}</p>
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
                  <p className="mt-2 text-[13px] text-parchment-muted">Works once. Whoever redeems it first gets Pro on their account.</p>
                </Panel>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="space-y-6">
          <Panel
            title="Members"
            eyebrow={`${passes.filter((p) => !p.revoked && p.ends_on >= today).length} active`}
            icon={Users}
            action={
              <button className="icon-btn" onClick={() => void load()} aria-label="Refresh" title="Refresh">
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>
            }
          >
            {passes.length === 0 ? (
              <Empty>{loading ? "Loading…" : "No members yet."}</Empty>
            ) : (
              <ul className="space-y-2">
                {passes.map((p) => {
                  const active = !p.revoked && p.ends_on >= today;
                  return (
                    <li key={p.email} className="border-b border-parchment/25 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="font-display text-lg">{p.name || p.email.split("@")[0]}</span>
                          <span className="block truncate text-xs text-parchment-muted">{p.email}</span>
                        </span>
                        <span className={cn("chip shrink-0", active ? "border-racing-500/60 text-racing-500" : "border-oxblood-500/50 text-oxblood-500")}>
                          {p.revoked ? "Cancelled" : active ? "Active" : "Ended"}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-parchment-muted">
                        <span className="tabular">until {fmt(p.ends_on)}</span>
                        <span className="flex gap-1">
                          <button className="btn-ghost px-2 py-1 text-xs" onClick={() => update(p, { ends_on: addMonths(1, p.ends_on > today ? p.ends_on : today), revoked: false })}>
                            +1 month
                          </button>
                          {p.revoked ? (
                            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => update(p, { revoked: false })}>
                              <RotateCcw size={12} /> Restore
                            </button>
                          ) : (
                            <button
                              className="btn-ghost px-2 py-1 text-xs text-oxblood-500"
                              onClick={async () => (await ask("Cancel Pro now?", `${p.email} loses Pro straight away.`, "Cancel Pro", "Keep Pro")) && update(p, { revoked: true })}
                            >
                              <Ban size={12} /> Cancel
                            </button>
                          )}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Unused codes" eyebrow={`${unclaimed.length} waiting`} icon={Ticket} delay={0.05}>
            {unclaimed.length === 0 ? (
              <Empty>Every code you&apos;ve made has been redeemed.</Empty>
            ) : (
              <ul className="space-y-2">
                {unclaimed.map((c) => (
                  <li key={c.code} className="flex items-center justify-between gap-2 border-b border-parchment/25 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="font-mono text-gold-light">{c.code}</span>
                      <span className="block text-xs text-parchment-muted">
                        {c.name} · until {fmt(c.ends_on)}
                      </span>
                    </span>
                    <span className="flex">
                      <button className="icon-btn h-7 w-7" title="Copy message" aria-label="Copy message" onClick={() => copy(message(c), c.code)}>
                        {copied === c.code ? <Check size={13} /> : <ClipboardCopy size={13} />}
                      </button>
                      <button className="icon-btn h-7 w-7" title="Delete code" aria-label="Delete code" onClick={() => deleteCode(c)}>
                        <Trash2 size={13} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
