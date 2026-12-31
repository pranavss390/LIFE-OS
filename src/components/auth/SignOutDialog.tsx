"use client";

import { motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSync } from "@/components/sync/Sync";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { clearDevice } from "@/lib/deviceOwner";
import { useAuth } from "./Auth";

/** Sends anything still waiting, then signs out, taking the entries off this device or leaving them for next time. */
export function SignOutDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const { signOut } = useAuth();
  const { active, finish } = useSync();
  const box = useDialogFocus<HTMLDivElement>(true);
  // null while checking that the account has everything
  const [safe, setSafe] = useState<boolean | null>(active ? null : false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!active) return;
    let live = true;
    finish().then((ok) => live && setSafe(ok));
    return () => {
      live = false;
    };
  }, [active, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const leave = async (remove: boolean) => {
    setBusy(true);
    setError("");
    // Something may have been written since the first check, in another tab for one.
    if (remove && !(await finish())) {
      setSafe(false);
      return setBusy(false);
    }
    if (!(await signOut())) {
      setError("Couldn't reach the server, so you're still signed in. Check your connection and try again.");
      return setBusy(false);
    }
    if (remove) clearDevice();
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 px-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <motion.div ref={box} role="dialog" aria-modal="true" aria-labelledby="signout-title" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass w-full max-w-sm p-6">
        <div className="mb-1 flex items-center justify-between">
          <h2 id="signout-title" className="font-headline text-2xl">
            Sign out
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" disabled={busy}>
            <X size={16} />
          </button>
        </div>
        <p className="font-sans text-[13px] text-parchment-muted [overflow-wrap:anywhere]">{email}</p>
        <p className="mt-3 text-[15px] leading-relaxed text-parchment-dim" role="status">
          {safe === null
            ? "Checking that your account has everything…"
            : safe
              ? "Your account has all your entries. On a shared computer, remove them from this browser."
              : active
                ? "Some entries haven't reached your account yet, so they'll stay in this browser until you sign in here again."
                : "Your entries are only in this browser. They'll be here when you sign in again."}
        </p>
        <p className="font-sans mt-2 text-[13px] text-parchment-muted">If they stay, anyone else who signs in to Sepra here won&apos;t see them.</p>
        {error && <p className="font-sans mt-3 text-[13px] text-oxblood-500">{error}</p>}
        <div className="mt-5 space-y-2">
          {safe && (
            <button type="button" className="btn-gold w-full" disabled={busy} onClick={() => leave(true)}>
              {busy && <Loader2 size={15} className="animate-spin" />} Sign out and remove entries
            </button>
          )}
          <button type="button" className={safe ? "btn-ghost w-full border-parchment/[0.14]" : "btn-gold w-full"} disabled={busy || safe === null} onClick={() => leave(false)}>
            {safe === null && <Loader2 size={15} className="animate-spin" />} {safe ? "Sign out and keep them here" : "Sign out"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
