"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Crown, KeyRound, Lock, Sparkles, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { cryptoAvailable, normaliseCode, PRO_CONTACT, PRO_PERKS, verifyCode, type License } from "@/lib/pro";
import { cn, dayKey } from "@/lib/utils";
import type { Module } from "@/lib/chapters";
import { useAuth } from "@/components/auth/Auth";
import { cleanCloudCode, redeemError, sb, type Pass } from "@/lib/supabase";

const PASS_CACHE = "lifeos-cache:pass";
function readPassCache(email: string): Pass | null | undefined {
  try {
    const c = JSON.parse(localStorage.getItem(PASS_CACHE) || "null");
    return c && c.email === email ? c.pass : undefined;
  } catch {
    return undefined;
  }
}
function writePassCache(email: string, pass: Pass | null) {
  try {
    localStorage.setItem(PASS_CACHE, JSON.stringify({ email, pass }));
  } catch {}
}

type Status = "checking" | "free" | "pro" | "expired";

interface ProState {
  status: Status;
  isPro: boolean;
  license: License | null;
  daysLeft: number;
  redeem: (code: string) => Promise<{ ok: boolean; message: string }>;
  remove: () => void;
  openDialog: (prefill?: string) => void;
}

const Ctx = createContext<ProState | null>(null);

export function usePro() {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePro outside ProProvider");
  return v;
}

/** Today, never earlier than the latest day this device has already seen (blunts clock rollback). */
function effectiveToday(seen: string) {
  const t = dayKey();
  return seen && seen > t ? seen : t;
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + "T00:00:00") - Date.parse(a + "T00:00:00")) / 864e5);
}

export function ProProvider({ children }: { children: React.ReactNode }) {
  const [code, setCode, { hydrated }] = useLocalStorage<string>("pro-license", "");
  const [seen, setSeen] = useLocalStorage<string>("pro-seen", "");
  const [license, setLicense] = useState<License | null>(null);
  const [status, setStatus] = useState<Status>("checking");
  const [dialog, setDialog] = useState<{ open: boolean; prefill: string }>({ open: false, prefill: "" });
  const { cloud, email } = useAuth();
  // undefined = not loaded yet, null = no pass on this account
  const [pass, setPass] = useState<Pass | null | undefined>(undefined);

  /* ── Accounts on: the pass lives in Supabase, keyed by the signed-in email ── */
  const loadPass = useCallback(async () => {
    if (!cloud || !email) return;
    const { data, error } = await sb().from("pro_passes").select("*").eq("email", email).maybeSingle();
    if (error) {
      // offline or server trouble: fall back to the last pass we saw for this account
      setPass((p) => (p === undefined ? (readPassCache(email) ?? null) : p));
      return;
    }
    setPass(data as Pass | null);
    writePassCache(email, data as Pass | null);
  }, [cloud, email]);

  useEffect(() => {
    if (!cloud || !email) return;
    const cached = readPassCache(email);
    if (cached !== undefined) setPass(cached);
    void loadPass();
    const onFocus = () => void loadPass();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [cloud, email, loadPass]);

  useEffect(() => {
    if (!cloud || !hydrated) return;
    const today = effectiveToday(seen);
    if (today !== seen) setSeen(today);
    if (pass === undefined) return setStatus("checking");
    if (!pass || pass.revoked) {
      setLicense(null);
      return setStatus("free");
    }
    const lic: License = { n: pass.name, e: pass.ends_on, i: pass.code ?? "granted", s: pass.granted_at.slice(0, 10) };
    setLicense(lic);
    setStatus(lic.e >= today ? "pro" : "expired");
  }, [cloud, pass, hydrated, seen, setSeen]);

  /* ── Accounts off: offline signed codes stored on this device ── */
  useEffect(() => {
    if (cloud || !hydrated) return;
    const today = effectiveToday(seen);
    if (today !== seen) setSeen(today);
    let cancelled = false;
    (async () => {
      if (!code) {
        setLicense(null);
        setStatus("free");
        return;
      }
      const lic = await verifyCode(code);
      if (cancelled) return;
      setLicense(lic);
      setStatus(!lic ? "free" : lic.e >= today ? "pro" : "expired");
    })();
    return () => {
      cancelled = true;
    };
  }, [cloud, code, hydrated, seen, setSeen]);

  const redeem = useCallback(
    async (raw: string) => {
      if (cloud) {
        const { data, error } = await sb().rpc("redeem_code", { p_code: cleanCloudCode(raw) });
        if (error) return { ok: false, message: redeemError(error.message) };
        const p = data as Pass;
        setPass(p);
        writePassCache(email, p);
        return { ok: true, message: `Welcome to Pro${p.name ? ", " + p.name : ""}. Unlocked until ${fmt(p.ends_on)}.` };
      }
      if (!cryptoAvailable()) return { ok: false, message: "This browser can't check codes here. Open the site over https." };
      const lic = await verifyCode(raw);
      if (!lic) return { ok: false, message: "That code isn't valid. Check it was copied in full." };
      const today = effectiveToday(seen);
      if (lic.e < today) return { ok: false, message: `That code ended on ${fmt(lic.e)}. Ask for a renewal code.` };
      setCode(normaliseCode(raw));
      return { ok: true, message: `Welcome to Pro, ${lic.n}. Unlocked until ${fmt(lic.e)}.` };
    },
    [cloud, email, seen, setCode],
  );

  const openDialog = useCallback((prefill = "") => setDialog({ open: true, prefill }), []);

  const today = hydrated ? effectiveToday(seen) : dayKey();
  const value: ProState = {
    status,
    isPro: status === "pro",
    license,
    daysLeft: license ? daysBetween(today, license.e) + 1 : 0,
    redeem,
    remove: () => (cloud ? undefined : setCode("")),
    openDialog,
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      <RedeemDialog open={dialog.open} prefill={dialog.prefill} onClose={() => setDialog({ open: false, prefill: "" })} />
    </Ctx.Provider>
  );
}

export function fmt(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

/* ── Redeem form (used inline on locked sections and in the dialog) ── */

function RedeemForm({ prefill = "", autoSubmit = false, onDone }: { prefill?: string; autoSubmit?: boolean; onDone?: () => void }) {
  const { redeem } = usePro();
  const { cloud } = useAuth();
  const [value, setValue] = useState(prefill);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const submit = async (v = value) => {
    if (!v.trim()) return;
    setBusy(true);
    const r = await redeem(v);
    setResult(r);
    setBusy(false);
    if (r.ok && onDone) setTimeout(onDone, 1600);
  };

  useEffect(() => {
    setValue(prefill);
    if (prefill && autoSubmit) void submit(prefill);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill, autoSubmit]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="space-y-2"
    >
      <div className="relative">
        <KeyRound size={15} className="absolute left-3 top-3 text-gold/70" />
        <textarea
          className="input min-h-[52px] resize-none break-all pl-9 font-mono text-xs"
          placeholder={cloud ? "Enter your code (LOS-XXXX-XXXX)" : "Paste your redeem code (LOS1…)"}
          value={value}
          rows={2}
          onChange={(e) => {
            setValue(e.target.value);
            setResult(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          aria-label="Redeem code"
        />
      </div>
      <button type="submit" className="btn-gold w-full" disabled={busy || !value.trim()}>
        <Sparkles size={15} /> {busy ? "Checking…" : "Redeem"}
      </button>
      <AnimatePresence>
        {result && (
          <motion.p
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={cn(
              "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm",
              result.ok ? "border-gold/40 bg-gold/[0.06] text-gold-light" : "border-oxblood-500/50 text-oxblood-500",
            )}
          >
            {result.ok ? <Check size={15} className="mt-0.5 shrink-0" /> : <X size={15} className="mt-0.5 shrink-0" />}
            {result.message}
          </motion.p>
        )}
      </AnimatePresence>
    </form>
  );
}

function Perks() {
  return (
    <ul className="grid gap-1.5 sm:grid-cols-2">
      {PRO_PERKS.map((p) => (
        <li key={p} className="flex items-start gap-2 text-sm text-parchment-dim">
          <Crown size={13} className="mt-1 shrink-0 text-gold" />
          {p}
        </li>
      ))}
    </ul>
  );
}

function RedeemDialog({ open, prefill, onClose }: { open: boolean; prefill: string; onClose: () => void }) {
  const { status, license, daysLeft, remove } = usePro();
  const { cloud, email } = useAuth();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-label="Sepra OS Pro"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            className="glass max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-b-none p-6 sm:rounded-2xl"
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <p className="eyebrow mb-1">Membership</p>
                <h2 className="font-display text-3xl">Sepra OS Pro</h2>
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            {status === "pro" && license ? (
              <div className="rounded-xl border border-gold/40 bg-gold/[0.06] p-4">
                <p className="flex items-center gap-2 font-display text-xl">
                  <Crown size={18} className="text-gold" /> Pro · {license.n}
                </p>
                <p className="mt-1 text-sm text-parchment-dim">
                  Valid until <span className="text-gold-light">{fmt(license.e)}</span> · {daysLeft} day{daysLeft === 1 ? "" : "s"} left
                </p>
                {license.i !== "granted" && <p className="mt-1 text-[11px] text-parchment-muted">Code {license.i}</p>}
              </div>
            ) : status === "expired" && license ? (
              <div className="rounded-xl border border-oxblood-500/50 bg-oxblood-deep/40 p-4 text-sm">
                <p className="font-medium text-parchment">Your Pro pass ended on {fmt(license.e)}.</p>
                <p className="mt-1 text-parchment-dim">Everything you wrote is still here — enter a renewal code to open it again.</p>
              </div>
            ) : (
              <>
                <p className="mb-3 font-serif text-lg italic text-parchment-dim">Every chapter, every room, every tool.</p>
                <Perks />
              </>
            )}

            <div className="gold-rule my-5" />
            <p className="eyebrow mb-2">{status === "pro" ? "Have a renewal code?" : "Redeem a code"}</p>
            <RedeemForm prefill={prefill} autoSubmit={!!prefill} />
            <p className="mt-3 text-xs text-parchment-muted">{PRO_CONTACT}</p>

            {cloud && email && (
              <p className="mt-4 text-[11px] text-parchment-muted">
                Signed in as <span className="text-parchment-dim">{email}</span>. Pro follows your account to any device.
              </p>
            )}
            {license && !cloud && (
              <button className="btn-ghost mt-4 text-xs text-parchment-muted" onClick={remove}>
                Remove code from this device
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Top-bar button: “Unlock Pro”, or a “Pro · name” badge. */
export function ProBadge() {
  const { status, license, daysLeft, openDialog } = usePro();
  if (status === "checking") return <span className="h-8 w-8" />;
  if (status === "pro" && license)
    return (
      <button
        onClick={() => openDialog()}
        className="flex items-baseline gap-1.5 border-b-2 border-gold px-1 pb-0.5 text-gold transition-colors duration-200 hover:text-parchment"
        title={`Pro until ${fmt(license.e)}`}
      >
        <Crown size={13} className="self-center" />
        <span className="font-display text-[17px] font-bold italic leading-none">Pro</span>
        {daysLeft <= 7 && <span className="font-sans text-[12px] font-semibold">· {daysLeft}d left</span>}
      </button>
    );
  const expired = status === "expired";
  return (
    <button
      onClick={() => openDialog()}
      className={cn(
        "group relative mr-2 flex items-baseline gap-1.5 border px-3 pb-1.5 pt-1 text-obsidian-950",
        "shadow-[3px_3px_0_0_rgb(var(--c-parchment))] transition-[transform,box-shadow,background-color] duration-150 ease-out",
        "hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_0_rgb(var(--c-parchment))]",
        "active:translate-x-[3px] active:translate-y-[3px] active:shadow-none",
        expired ? "border-oxblood-500 bg-oxblood-500" : "border-gold bg-gold",
      )}
    >
      <span className="font-sans text-[13px] font-semibold leading-none">{expired ? "Renew" : "Unlock"}</span>
      <span className="font-display text-[18px] font-extrabold italic leading-none tracking-[-0.01em]">Pro</span>
    </button>
  );
}

/** Shown in place of a Pro section: a faded sketch of the room behind a locked door. */
export function LockedModule({ mod }: { mod: Module }) {
  const { status, license } = usePro();
  const Icon = mod.icon;
  return (
    <div className="relative overflow-hidden rounded-2xl border border-parchment/10">
      {/* faded preview */}
      <div aria-hidden className="pointer-events-none absolute inset-0 select-none overflow-hidden p-6 opacity-30 blur-[3px]">
        <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
          <div className="space-y-3 rounded-2xl border border-parchment/[0.14] bg-obsidian-800/60 p-5">
            <div className="h-4 w-40 rounded bg-gold/50" />
            <div className="h-3 w-full rounded bg-parchment/20" />
            <div className="h-3 w-5/6 rounded bg-parchment/20" />
            <div className="h-40 rounded-xl bg-racing-900/60" />
            <div className="flex gap-2">
              <div className="h-8 w-24 rounded bg-gold/40" />
              <div className="h-8 w-24 rounded bg-racing-500/40" />
            </div>
          </div>
          <div className="space-y-3 rounded-2xl border border-parchment/[0.14] bg-obsidian-800/60 p-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="h-3 w-3 rounded-full bg-gold/50" />
                <div className="h-3 flex-1 rounded bg-parchment/20" />
              </div>
            ))}
            <div className="flex h-24 items-end gap-1.5">
              {[40, 70, 30, 90, 60, 80, 50].map((h, i) => (
                <div key={i} className="flex-1 rounded-t bg-gold/40" style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="absolute inset-0 bg-obsidian/85" />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="absolute inset-0 flex items-center justify-center p-4"
      >
        <div className="glass w-full max-w-md p-6 text-center">
          <div className="relative mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-parchment/15 bg-obsidian-700">
            <Icon size={22} className="text-gold-light" />
            <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-gold text-obsidian">
              <Lock size={12} strokeWidth={2.5} />
            </span>
          </div>
          <p className="eyebrow">A Pro room</p>
          <h3 className="mt-1 font-display text-2xl">{mod.label}</h3>
          <p className="mt-1 font-serif italic text-parchment-dim">
            {status === "expired" && license ? `Your pass ended on ${fmt(license.e)} — your entries are safe and waiting.` : mod.blurb}
          </p>
          <div className="mt-4 text-left">
            <RedeemForm />
          </div>
          <p className="mt-3 text-xs text-parchment-muted">{PRO_CONTACT}</p>
        </div>
      </motion.div>
      <div className="h-[520px]" />
    </div>
  );
}
