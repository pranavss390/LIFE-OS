"use client";

import type { Session } from "@supabase/supabase-js";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, LogIn, LogOut, Mail, ShieldCheck, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MenuRow } from "@/components/ui/MenuRow";
import { SignOutDialog } from "./SignOutDialog";
import { adoptGuest, claimDevice, GUEST } from "@/lib/deviceOwner";
import { isGuest, leaveApp, SIGN_IN, setGuest } from "@/lib/entry";
import { saveFirstLine } from "@/lib/firstLine";
import { AUTH_KEY, CLOUD, sb } from "@/lib/supabase";
import { PressPicture } from "@/components/layout/front/PressPicture";
import { Mark } from "@/components/ui/Mark";
import { useNow } from "@/hooks/useNow";
import { cn } from "@/lib/utils";

/** The sign-in server's faults in words that say what to do. */
type Fault = { status?: number; message: string; name?: string };
const unreachable = (e: Fault) => !e.status || e.status >= 500 || /fetch|network|load failed/i.test(e.message);
const said = (e: Fault) =>
  e.status === 429
    ? "Too many emails just now. Wait a minute and try again."
    : unreachable(e)
      ? navigator.onLine === false
        ? "You are not connected to the internet. Connect, then try again."
        : "The sign-in service did not answer. Wait a moment, then try again."
      : e.message;

/** Where an unlock link waits while its owner signs in. */
export const PENDING_REDEEM = "lifeos-pending-redeem";

interface AuthState {
  cloud: boolean;
  ready: boolean;
  session: Session | null;
  /** using Sepra on this device without an account */
  guest: boolean;
  email: string;
  isAdmin: boolean;
  /** false if the server couldn't be reached, so the account is still signed in */
  signOut: () => Promise<boolean>;
}

const Ctx = createContext<AuthState>({ cloud: false, ready: true, session: null, guest: false, email: "", isAdmin: false, signOut: async () => false });

export const useAuth = () => useContext(Ctx);

function savedSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(AUTH_KEY) ?? "null") as Session | null;
    return s?.user?.id ? s : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!CLOUD);
  const [session, setSession] = useState<Session | null>(null);
  const [guest, setGuestHere] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!CLOUD) return;
    keepRedeem();
    let shown = "";
    // No account to wait for: a guest's paper opens straight away.
    if (isGuest() && !savedSession()) {
      claimDevice(GUEST);
      saveFirstLine();
      shown = GUEST;
      setGuestHere(true);
      if (!arriving()) setReady(true);
    }
    const client = sb();
    const show = (s: Session | null) => {
      // With no connection an expired sign-in can't be renewed, which isn't the same as being signed out:
      // the login library keeps it saved until the server refuses it.
      const now = s ?? savedSession();
      const uid = now?.user.id ?? "";
      // This tab is on the sign-in page, so no page is holding the guest's entries while they join the account.
      const here = shown === GUEST && (arriving() || window.location.hash === SIGN_IN);
      if (uid) {
        if (isGuest()) adoptGuest(uid);
        else claimDevice(uid);
        setGuest(false);
        setGuestHere(false);
        if (window.location.hash === SIGN_IN) goBack();
      }
      // Another tab switched accounts: start clean rather than show one person's page to the other.
      if (shown && uid && uid !== shown && !here) return window.location.reload();
      shown = uid || (shown === GUEST ? GUEST : "");
      setSession(now);
      setReady(true);
    };
    if (!navigator.onLine && savedSession()) show(null);
    client.auth.getSession().then(({ data }) => show(data.session));
    const { data } = client.auth.onAuthStateChange((_e, s) => show(s));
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
    if (!CLOUD) return false;
    const { error } = await sb().auth.signOut();
    if (error && savedSession()) return false;
    try {
      localStorage.removeItem("lifeos-cache:pass");
    } catch {}
    return true;
  }, []);

  return <Ctx.Provider value={{ cloud: CLOUD, ready, session, guest, email, isAdmin, signOut }}>{children}</Ctx.Provider>;
}

/** The address asks for something only an account can do. */
const wantsAccount = () => typeof window !== "undefined" && (window.location.hash === SIGN_IN || /^#(error|mint|redeem=)/.test(window.location.hash));

/** Keep an unlock link through the sign-in round trip. */
function keepRedeem() {
  if (!window.location.hash.startsWith("#redeem=")) return;
  try {
    localStorage.setItem(PENDING_REDEEM, decodeURIComponent(window.location.hash.slice(8)));
  } catch {}
}

/** Come back from an emailed link, whose key or fault is in the address. */
const arriving = () => /^#(access_token|error)/.test(window.location.hash);

/** With accounts switched on, nothing past this point renders until the visitor signs in or chooses to go without. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { cloud, ready, session, guest } = useAuth();
  const [asked, setAsked] = useState(wantsAccount);
  useEffect(() => {
    const read = () => {
      keepRedeem();
      setAsked(wantsAccount());
    };
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  if (!cloud) return <>{children}</>;
  if (!ready)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-gold/60" size={22} />
      </div>
    );
  if (session) return <>{children}</>;
  return <SignedOut guest={guest} asked={asked}>{children}</SignedOut>;
}

function SignedOut({ guest, asked, children }: { guest: boolean; asked: boolean; children: React.ReactNode }) {
  const inside = asked || guest;
  useEffect(() => {
    if (!inside) leaveApp();
  }, [inside]);
  if (asked) return <SignIn />;
  return guest ? <>{children}</> : null;
}

/** Leave the sign-in page for wherever the visitor was: their own paper, or the front door. */
function goBack() {
  history.replaceState(history.state, "", window.location.pathname + window.location.search);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

function hashError() {
  if (typeof window === "undefined") return "";
  const p = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const code = p.get("error_code");
  if (!p.get("error")) return "";
  history.replaceState(null, "", window.location.pathname + window.location.search);
  return code === "otp_expired" ? "That login link has expired or was already used. Send yourself a new one." : p.get("error_description") || "That login link didn't work. Try again.";
}

type Mode = "code" | "password" | "signup";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

function PasswordInput({ value, onChange, label, autoComplete, autoFocus }: { value: string; onChange: (v: string) => void; label: string; autoComplete: string; autoFocus?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <label className="mt-3 block">
      <span className="eyebrow">{label}</span>
      <div className="relative mt-1">
        <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gold/70" />
        <input
          className="input pl-9 pr-10"
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoFocus={autoFocus}
          aria-label={label}
        />
        <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-parchment-muted hover:text-gold" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>
          {show ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
    </label>
  );
}

function SignIn() {
  const { guest } = useAuth();
  const [mode, setMode] = useState<Mode>("code");
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [wait, setWait] = useState(0);

  useEffect(() => setError(hashError()), []);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const switchMode = (m: Mode, note = "") => {
    setMode(m);
    setError("");
    setInfo(note);
    setPassword("");
    setConfirmPw("");
  };

  const cleanEmail = () => {
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) {
      setError("Enter a valid email address.");
      return null;
    }
    return e;
  };

  const send = async () => {
    const e = cleanEmail();
    if (!e) return;
    setBusy(true);
    setError("");
    const { error } = await sb().auth.signInWithOtp({
      email: e,
      options: { emailRedirectTo: window.location.origin + window.location.pathname, shouldCreateUser: true },
    });
    setBusy(false);
    if (error) return setError(said(error));
    setEmail(e);
    setStep("code");
    setWait(60);
  };

  const signInPassword = async () => {
    const e = cleanEmail();
    if (!e || !password) return;
    setBusy(true);
    setError("");
    const { error } = await sb().auth.signInWithPassword({ email: e, password });
    setBusy(false);
    if (!error) return;
    if (error.status === 429) return setError("Too many tries just now. Wait a minute and try again.");
    if (unreachable(error)) return setError(said(error));
    if (/not confirmed/i.test(error.message)) return setError("This email isn't confirmed yet. Use “Email me a code instead” to sign in.");
    setError("Wrong email or password. If you've never set a password, sign in with an email code, then set one from the account menu at the top.");
  };

  const signUp = async () => {
    const e = cleanEmail();
    if (!e) return;
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters for your password.`);
    if (password !== confirmPw) return setError("The two passwords don't match.");
    setBusy(true);
    setError("");
    const { data, error } = await sb().auth.signUp({ email: e, password, options: { emailRedirectTo: window.location.origin + window.location.pathname } });
    setBusy(false);
    if (error) return setError(said(error));
    if (data.session) return; // confirmation switched off: already signed in
    if (data.user && data.user.identities?.length === 0)
      return setError("There's already an account with this email. Sign in with your password, or with an email code if you never set one.");
    setEmail(e);
    setStep("code");
    setWait(60);
  };

  const verify = async (token = code) => {
    if (token.length < 6) return;
    setBusy(true);
    setError("");
    const { error } = await sb().auth.verifyOtp({ email, token, type: mode === "signup" ? "signup" : "email" });
    setBusy(false);
    if (error && unreachable(error)) return setError(said(error));
    if (error) setError("That code didn't work. Check the latest email, or send a new one.");
  };

  const resend = async () => {
    if (mode !== "signup") return send();
    setBusy(true);
    const { error } = await sb().auth.resend({ type: "signup", email, options: { emailRedirectTo: window.location.origin + window.location.pathname } });
    setBusy(false);
    if (error) return setError(said(error));
    setWait(60);
  };

  const now = useNow(60_000);
  const lede = mode === "code" ? "With your email. No password needed." : mode === "password" ? "With your email and password." : "With your email and a password.";

  const emailField = (
    <label className="block">
      <span className="eyebrow">Email</span>
      <div className="relative mt-1">
        <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gold/70" />
        <input
          className="input pl-9"
          type="email"
          autoComplete={mode === "signup" ? "email" : "username"}
          inputMode="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoFocus={!email}
          aria-label="Email"
        />
      </div>
    </label>
  );

  const link = "text-parchment-muted hover:text-gold-light";

  return (
    <main className="relative z-10 min-h-screen md:grid md:grid-cols-[1.15fr_1fr]">
      <div className="relative h-[34vh] md:h-auto">{now && <PressPicture scene="court" now={now} className="absolute inset-0 h-full w-full" />}</div>
      <div className="flex flex-col justify-center px-5 pb-12 pt-6 sm:px-10 md:min-h-screen md:py-12 lg:px-16">
        <div className="w-full max-w-[420px]">
        <div className="mb-8 flex items-center justify-between gap-4">
          <p className="flex items-center gap-3 font-blackletter text-[34px] leading-none">
            <Mark className="h-10 w-10" /> Sepra
          </p>
          <button type="button" className="link" onClick={goBack}>
            Back
          </button>
        </div>
        <h1 className="mb-3 font-headline text-[52px] leading-[0.95] md:text-[64px]">{step !== "email" ? "Check your email" : mode === "signup" ? "Create your account" : "Sign in"}</h1>

        <AnimatePresence mode="wait">
          {step === "email" ? (
            <motion.form
              key={`email-${mode}`}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              onSubmit={(e) => {
                e.preventDefault();
                void (mode === "code" ? send() : mode === "password" ? signInPassword() : signUp());
              }}
            >
              <p className="mb-6 text-[20px] text-parchment-dim">{lede}</p>
              {info && <p className="font-sans mb-3 px-3 py-2 text-xs leading-relaxed text-parchment-dim bg-obsidian-700/70">{info}</p>}
              {emailField}
              {mode === "password" && <PasswordInput label="Password" value={password} onChange={setPassword} autoComplete="current-password" autoFocus={!!email} />}
              {mode === "signup" && (
                <>
                  <PasswordInput label="Password" value={password} onChange={setPassword} autoComplete="new-password" />
                  <PasswordInput label="Confirm password" value={confirmPw} onChange={setConfirmPw} autoComplete="new-password" />
                  <p className="font-sans mt-1 text-[13px] text-parchment-muted">At least {MIN_PASSWORD} characters. We&apos;ll email a code once to confirm it&apos;s your address.</p>
                </>
              )}
              <button type="submit" className="btn-gold mt-4 w-full" disabled={busy || !email.trim() || (mode !== "code" && !password)}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : mode === "code" ? <Mail size={15} /> : <ShieldCheck size={15} />}{" "}
                {mode === "code" ? "Email me a sign-in code" : mode === "password" ? "Sign in" : "Create account"}
              </button>

              <div className="font-sans mt-4 flex flex-col items-start gap-1 text-[15px]">
                {mode === "code" && (
                  <button type="button" className={cn("flex items-center gap-1.5", link)} onClick={() => switchMode("password")}>
                    <KeyRound size={12} /> Use a password instead
                  </button>
                )}
                {mode === "password" && (
                  <>
                    <button type="button" className={link} onClick={() => switchMode("code", "Forgot your password? Sign in with an email code, then choose a new password from the account menu at the top.")}>
                      Forgot password?
                    </button>
                    <button type="button" className={cn("flex items-center gap-1.5", link)} onClick={() => switchMode("code")}>
                      <Mail size={12} /> Email me a code instead
                    </button>
                    <button type="button" className={link} onClick={() => switchMode("signup")}>
                      New here? Create an account with a password
                    </button>
                  </>
                )}
                {mode === "signup" && (
                  <button type="button" className={cn("flex items-center gap-1", link)} onClick={() => switchMode("password")}>
                    <ArrowLeft size={12} /> I already have an account
                  </button>
                )}
              </div>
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
              <p className="mb-6 text-[19px] text-parchment-dim">
                We sent an email to <span className="text-gold-light">{email}</span>.<br />
                {mode === "signup" ? "Enter its code to confirm your account." : "Tap the link in it, or enter its code here."}
              </p>
              <input
                className="input !text-[34px] font-headline tracking-[0.3em]"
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
                {busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />} {mode === "signup" ? "Confirm" : "Sign in"}
              </button>
              <div className="font-sans mt-3 flex items-center justify-between text-xs">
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
                <button type="button" className={cn("text-parchment-muted", wait ? "opacity-50" : "hover:text-gold-light")} disabled={wait > 0 || busy} onClick={resend}>
                  {wait ? `Resend in ${wait}s` : "Resend email"}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {error && <p className="mt-4 px-3 py-2 text-sm text-oxblood-500 bg-obsidian-700/70">{error}</p>}

        <p className="font-sans mt-10 text-[14px] leading-relaxed text-parchment-dim">
          {guest ? "What you have written here comes with you. " : "Everything you write is saved on your device. "}With Pro, it also syncs to your account so it follows you to any device.
        </p>
        </div>
      </div>
    </main>
  );
}

/** Set or change the password on a signed-in account. */
function PasswordDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  // With "Secure password change" on in Supabase, an older sign-in must confirm with an emailed code first.
  const [nonceSent, setNonceSent] = useState(false);
  const [nonce, setNonce] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (pw !== pw2) return setError("The two passwords don't match.");
    setBusy(true);
    setError("");
    if (nonceSent && !nonce.trim()) {
      setBusy(false);
      return setError("Enter the code we emailed you.");
    }
    const { error } = await sb().auth.updateUser(nonceSent ? { password: pw, nonce: nonce.trim() } : { password: pw });
    if (error && !nonceSent && (error.code === "reauthentication_needed" || /reauthenticat/i.test(error.message))) {
      const { error: e2 } = await sb().auth.reauthenticate();
      setBusy(false);
      if (e2) return setError(e2.message);
      setNonceSent(true);
      return setError("");
    }
    setBusy(false);
    if (error)
      return setError(
        /different from the old/i.test(error.message)
          ? "That's already your password. Pick a new one."
          : nonceSent && /nonce|otp|expired|invalid/i.test(error.message)
            ? "That code isn't right or has expired. Check the latest email."
            : error.message,
      );
    setDone(true);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 px-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.form
        onSubmit={save}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass w-full max-w-sm p-6"
        role="dialog"
        aria-label="Password"
      >
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-headline text-2xl">Password</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        {done ? (
          <>
            <p className="mt-2 text-sm text-parchment-dim">
              Saved. Next time you can sign in with <span className="text-gold-light">{email}</span> and this password, or still use an email code.
            </p>
            <button type="button" className="btn-gold mt-5 w-full" onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <p className="font-sans text-xs text-parchment-muted">
              Set a password for <span className="text-parchment-dim">{email}</span>. Email codes keep working too.
            </p>
            <input type="email" className="hidden" autoComplete="username" value={email} readOnly />
            <PasswordInput label="New password" value={pw} onChange={setPw} autoComplete="new-password" autoFocus />
            <PasswordInput label="Confirm password" value={pw2} onChange={setPw2} autoComplete="new-password" />
            {nonceSent && (
              <label className="mt-3 block">
                <span className="font-sans text-xs text-parchment-dim">To keep your account safe, enter the code we just emailed to {email}.</span>
                <input className="input mt-1" inputMode="numeric" autoComplete="one-time-code" aria-label="Confirmation code" value={nonce} onChange={(e) => setNonce(e.target.value)} autoFocus />
              </label>
            )}
            {error && <p className="font-sans mt-3 text-xs text-oxblood-500">{error}</p>}
            <button className="btn-gold mt-5 w-full" disabled={busy || !pw || !pw2}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />} Save password
            </button>
          </>
        )}
      </motion.form>
    </div>
  );
}

/** Top-bar password and sign-out buttons, shown only when accounts are on. */
export function AccountButton() {
  const { cloud, session, guest, email } = useAuth();
  const [pwOpen, setPwOpen] = useState(false);
  const [outOpen, setOutOpen] = useState(false);
  const closeOut = useCallback(() => setOutOpen(false), []);
  const close = useCallback(() => setPwOpen(false), []);
  if (cloud && guest) return <MenuRow icon={LogIn} label="Sign in or make an account" onClick={() => (window.location.hash = SIGN_IN)} />;
  if (!cloud || !session) return null;
  return (
    <>
      <MenuRow icon={KeyRound} label="Set or change password" onClick={() => setPwOpen(true)} />
      <MenuRow
        icon={LogOut}
        label="Sign out"
        onClick={() => setOutOpen(true)}
      />
      {pwOpen && createPortal(<PasswordDialog email={email} onClose={close} />, document.body)}
      {outOpen && createPortal(<SignOutDialog email={email} onClose={closeOut} />, document.body)}
    </>
  );
}
