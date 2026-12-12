"use client";

import type { Session } from "@supabase/supabase-js";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Loader2, LogOut, Mail, ShieldCheck } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CLOUD, sb } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/** Where an unlock link waits while its owner signs in. */
export const PENDING_REDEEM = "lifeos-pending-redeem";

interface AuthState {
  cloud: boolean;
  ready: boolean;
  session: Session | null;
  email: string;
  isAdmin: boolean;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState>({ cloud: false, ready: true, session: null, email: "", isAdmin: false, signOut: async () => {} });

export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!CLOUD);
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!CLOUD) return;
    // keep an unlock link through the sign-in round trip
    if (window.location.hash.startsWith("#redeem=")) {
      try {
        localStorage.setItem(PENDING_REDEEM, decodeURIComponent(window.location.hash.slice(8)));
      } catch {}
    }
    const client = sb();
    client.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = client.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const email = session?.user.email?.toLowerCase() ?? "";

  useEffect(() => {
    if (!CLOUD || !email) return setIsAdmin(false);
    let live = true;
    sb()
      .rpc("is_admin")
      .then(({ data }) => live && setIsAdmin(data === true));
    return () => {
      live = false;
    };
  }, [email]);

  const signOut = useCallback(async () => {
    if (!CLOUD) return;
    await sb().auth.signOut();
    try {
      localStorage.removeItem("lifeos-cache:pass");
    } catch {}
  }, []);

  return <Ctx.Provider value={{ cloud: CLOUD, ready, session, email, isAdmin, signOut }}>{children}</Ctx.Provider>;
}

/** With Supabase switched on, nothing past this point renders until the visitor signs in. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { cloud, ready, session } = useAuth();
  if (!cloud) return <>{children}</>;
  if (!ready)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-gold/60" size={22} />
      </div>
    );
  if (!session) return <SignIn />;
  return <>{children}</>;
}

function hashError() {
  if (typeof window === "undefined") return "";
  const p = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const code = p.get("error_code");
  if (!p.get("error")) return "";
  history.replaceState(null, "", window.location.pathname + window.location.search);
  return code === "otp_expired" ? "That login link has expired or was already used. Send yourself a new one." : p.get("error_description") || "That login link didn't work. Try again.";
}

function SignIn() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);

  useEffect(() => setError(hashError()), []);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async () => {
    const e = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return setError("Enter a valid email address.");
    setBusy(true);
    setError("");
    const { error } = await sb().auth.signInWithOtp({
      email: e,
      options: { emailRedirectTo: window.location.origin + window.location.pathname, shouldCreateUser: true },
    });
    setBusy(false);
    if (error) return setError(error.status === 429 ? "Too many emails just now. Wait a minute and try again." : error.message);
    setEmail(e);
    setStep("code");
    setWait(60);
  };

  const verify = async (token = code) => {
    if (token.length < 6) return;
    setBusy(true);
    setError("");
    const { error } = await sb().auth.verifyOtp({ email, token, type: "email" });
    setBusy(false);
    if (error) setError("That code didn't work. Check the latest email, or send a new one.");
  };

  return (
    <main className="relative z-10 flex min-h-screen items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 16, filter: "blur(8px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="glass w-full max-w-md p-8"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-gold/50 bg-gradient-to-b from-oxblood-700 to-oxblood-deep font-display text-2xl italic text-gold-light shadow-glow">
            L
          </span>
          <p className="eyebrow mb-1">Vita bene ordinata</p>
          <h1 className="font-display text-4xl">Life OS</h1>
          <div className="gold-rule mt-4 w-24" />
        </div>

        <AnimatePresence mode="wait">
          {step === "email" ? (
            <motion.form
              key="email"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <p className="mb-4 text-center font-serif text-lg italic text-parchment-dim">Sign in with your email. No password needed.</p>
              <label className="block">
                <span className="eyebrow">Email</span>
                <div className="relative mt-1">
                  <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gold/70" />
                  <input
                    className="input pl-9"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoFocus
                    aria-label="Email"
                  />
                </div>
              </label>
              <button type="submit" className="btn-gold mt-4 w-full" disabled={busy || !email.trim()}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Mail size={15} />} Email me a sign-in code
              </button>
            </motion.form>
          ) : (
            <motion.form
              key="code"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                void verify();
              }}
            >
              <p className="mb-4 text-center text-sm text-parchment-dim">
                We sent an email to <span className="text-gold-light">{email}</span>.<br />
                Tap the link in it, or enter its code here.
              </p>
              <input
                className="input text-center font-mono text-2xl tracking-[0.5em]"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="••••••"
                maxLength={10}
                value={code}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "");
                  setCode(v);
                  setError("");
                  if (v.length === 6 || v.length === 8) void verify(v);
                }}
                autoFocus
                aria-label="Sign-in code"
              />
              <button type="submit" className="btn-gold mt-4 w-full" disabled={busy || code.length < 6}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />} Sign in
              </button>
              <div className="mt-3 flex items-center justify-between text-xs">
                <button
                  type="button"
                  className="flex items-center gap-1 text-parchment-muted hover:text-parchment"
                  onClick={() => {
                    setStep("email");
                    setCode("");
                    setError("");
                  }}
                >
                  <ArrowLeft size={12} /> Different email
                </button>
                <button type="button" className={cn("text-parchment-muted", wait ? "opacity-50" : "hover:text-gold-light")} disabled={wait > 0 || busy} onClick={send}>
                  {wait ? `Resend in ${wait}s` : "Resend email"}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {error && <p className="mt-4 rounded-lg border border-oxblood-500/50 px-3 py-2 text-sm text-oxblood-500">{error}</p>}

        <p className="mt-6 text-center text-[11px] leading-relaxed text-parchment-muted">
          Your account only holds your email and membership. Everything you write stays on this device.
        </p>
      </motion.div>
    </main>
  );
}

/** Top-bar sign-out, shown only when accounts are on. */
export function AccountButton() {
  const { cloud, session, email, signOut } = useAuth();
  if (!cloud || !session) return null;
  return (
    <button
      className="icon-btn"
      title={`Signed in as ${email}. Sign out`}
      aria-label="Sign out"
      onClick={() => {
        if (confirm(`Sign out of ${email}?\n\nYour entries stay on this device.`)) void signOut();
      }}
    >
      <LogOut size={16} />
    </button>
  );
}
