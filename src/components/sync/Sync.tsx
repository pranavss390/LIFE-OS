"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Cloud, CloudOff, Lock, RefreshCw, TriangleAlert } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/Auth";
import { usePro } from "@/components/pro/Pro";
import { installTracking, SyncEngine, type SyncStatus } from "@/lib/sync";
import { cn } from "@/lib/utils";

interface SyncCtx {
  /** sync is running for this account (signed in, Pro) */
  active: boolean;
  status: SyncStatus;
  syncNow: () => void;
}

const Ctx = createContext<SyncCtx>({ active: false, status: { state: "off", last: null }, syncNow: () => {} });
export const useSync = () => useContext(Ctx);

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { cloud, session } = useAuth();
  const { isPro } = usePro();
  const uid = session?.user.id ?? "";
  const active = cloud && !!uid && isPro;
  const [status, setStatus] = useState<SyncStatus>({ state: "off", last: null });
  const engine = useRef<SyncEngine | null>(null);

  // Track changes from the start (signed in), so edits made before Pro syncs later.
  useEffect(() => {
    if (cloud && uid) installTracking();
  }, [cloud, uid]);

  useEffect(() => {
    if (!active) {
      setStatus({ state: "off", last: null });
      return;
    }
    const e = new SyncEngine(uid, setStatus);
    engine.current = e;
    e.start();
    return () => {
      e.stop();
      engine.current = null;
    };
  }, [active, uid]);

  const syncNow = useCallback(() => void engine.current?.syncNow(), []);
  return <Ctx.Provider value={{ active, status, syncNow }}>{children}</Ctx.Provider>;
}

function ago(ms: number | null) {
  if (!ms) return "not yet";
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** Top-bar cloud: sync state for Pro, an upgrade hint for everyone else signed in. */
export function SyncButton() {
  const { cloud, session } = useAuth();
  const { openDialog } = usePro();
  const { active, status, syncNow } = useSync();
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => tick((n) => n + 1), 10_000);
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => {
      clearInterval(t);
      document.removeEventListener("mousedown", close);
    };
  }, [open]);

  if (!cloud || !session) return null;

  if (!active)
    return (
      <button className="icon-btn relative" title="Sync across devices comes with Pro" aria-label="Sync (Pro)" onClick={() => openDialog()}>
        <CloudOff size={16} />
        <Lock size={9} className="absolute bottom-1 right-1 text-gold" />
      </button>
    );

  const s = status.state;
  const Icon = s === "syncing" ? RefreshCw : s === "offline" ? CloudOff : s === "error" ? TriangleAlert : Cloud;
  const label =
    s === "syncing" ? "Syncing…" : s === "offline" ? "Offline: changes are saved here and sync when you're back" : s === "error" ? "Sync stopped" : `Synced ${ago(status.last)}`;

  return (
    <div className="relative" ref={box}>
      <button
        className={cn("icon-btn", s === "error" ? "text-oxblood-500" : s === "offline" ? "text-parchment-muted" : "text-gold")}
        title={label}
        aria-label={`Sync: ${label}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon size={16} className={cn(s === "syncing" && "animate-spin")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="glass absolute right-0 top-11 z-[70] w-64 p-4 text-left"
          >
            <p className="eyebrow mb-1">Sync · Pro</p>
            <p className="text-sm">{label}</p>
            {status.message && <p className="mt-1 text-xs text-oxblood-500">{status.message}</p>}
            <p className="mt-2 text-[11px] leading-relaxed text-parchment-muted">
              Everything you write is saved on this device first, then to your account, and appears on any device where you sign in.
            </p>
            <button className="btn-ghost mt-3 w-full py-1 text-xs" disabled={s === "syncing"} onClick={syncNow}>
              <RefreshCw size={12} className={cn(s === "syncing" && "animate-spin")} /> Sync now
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
