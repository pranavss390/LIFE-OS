"use client";

import { Cloud, CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { MenuRow } from "@/components/ui/MenuRow";
import { useAuth } from "@/components/auth/Auth";
import { usePro } from "@/components/pro/Pro";
import { SyncEngine, type SyncStatus } from "@/lib/sync";
import { cn } from "@/lib/utils";

interface SyncCtx {
  /** sync is running for this account (signed in, Pro) */
  active: boolean;
  status: SyncStatus;
  syncNow: () => void;
  /** send everything waiting; true once the account has it all */
  finish: () => Promise<boolean>;
}

const Ctx = createContext<SyncCtx>({ active: false, status: { state: "off", last: null }, syncNow: () => {}, finish: async () => false });
export const useSync = () => useContext(Ctx);

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { cloud, session } = useAuth();
  const { isPro } = usePro();
  const uid = session?.user.id ?? "";
  const active = cloud && !!uid && isPro;
  const [status, setStatus] = useState<SyncStatus>({ state: "off", last: null });
  const engine = useRef<SyncEngine | null>(null);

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
  const finish = useCallback(async () => (await engine.current?.finish()) ?? false, []);
  return <Ctx.Provider value={{ active, status, syncNow, finish }}>{children}</Ctx.Provider>;
}

function ago(ms: number | null) {
  if (!ms) return "not yet";
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** Sync state in the account menu for Pro, an upgrade hint for everyone else signed in. */
export function SyncButton() {
  const { cloud, session } = useAuth();
  const { openDialog } = usePro();
  const { active, status, syncNow } = useSync();
  const [, tick] = useState(0);

  // Keep "synced 2 min ago" honest while the menu is open
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => tick((n) => n + 1), 10_000);
    return () => clearInterval(t);
  }, [active]);

  if (!cloud || !session) return null;

  if (!active) return <MenuRow icon={CloudOff} label="Sync across devices" value="Pro" onClick={() => openDialog()} />;

  const s = status.state;
  const Icon = s === "syncing" ? RefreshCw : s === "offline" ? CloudOff : s === "error" ? TriangleAlert : Cloud;
  const label =
    s === "syncing" ? "Syncing…" : s === "offline" ? "Offline: changes are saved here and sync when you're back" : s === "error" ? "Sync stopped" : `Synced ${ago(status.last)}`;

  return (
    <div className="py-2.5 font-sans">
      <div className="flex items-center gap-3 text-[15px] font-semibold">
        <Icon size={16} className={cn("shrink-0", s === "syncing" && "animate-spin", s === "error" && "text-oxblood-500")} />
        <span className="min-w-0 flex-1" role="status">
          {label}
        </span>
        <button type="button" className="shrink-0 py-1 text-[14px] text-gold underline-offset-4 hover:underline disabled:opacity-50" disabled={s === "syncing"} onClick={syncNow}>
          Sync now
        </button>
      </div>
      {status.message && <p className="font-sans mt-1 text-[13px] text-oxblood-500">{status.message}</p>}
      <p className="font-sans mt-1 text-[13px] leading-snug text-parchment-muted">Saved on this device first, then to your account.</p>
    </div>
  );
}
