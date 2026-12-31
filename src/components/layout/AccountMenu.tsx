"use client";

import { Settings2, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DataVault } from "./DataVault";
import { ThemeButton } from "./ThemePicker";
import { AccountButton, useAuth } from "@/components/auth/Auth";
import { ProBadge, usePro } from "@/components/pro/Pro";
import { SyncButton, useSync } from "@/components/sync/Sync";
import { MenuRow } from "@/components/ui/MenuRow";
import { cn } from "@/lib/utils";

/** One button for the account, Pro, sync, backup and edition. A dot on it means something inside needs a look. */
export function AccountMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { email } = useAuth();
  const { status, license, daysLeft } = usePro();
  const sync = useSync();

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("mousedown", away);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const alert =
    sync.status.state === "error" ? "sync stopped" : status === "expired" ? "Pro ended" : status === "pro" && license && daysLeft <= 7 ? "Pro ends soon" : "";

  return (
    <div className="relative" ref={box}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={`Account and settings${alert ? `: ${alert}` : ""}`}
        title="Account and settings"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "relative flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] font-sans text-[15px] font-semibold transition-colors duration-200",
          open ? "border-parchment bg-parchment text-obsidian" : "border-parchment/70 text-parchment hover:border-gold hover:text-gold",
        )}
      >
        {email ? email[0].toUpperCase() : <UserRound size={16} />}
        {alert && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-gold ring-2 ring-obsidian" />}
      </button>
      {/* Hidden, not unmounted: the rows own their dialogs, and the edition row applies the theme */}
      <div
        id="account-menu"
        className={cn("absolute right-0 top-11 z-[70] w-72 border-[1.5px] border-parchment bg-obsidian px-4 py-1", !open && "hidden")}
        onClick={(e) => (e.target as HTMLElement).closest("[data-closes]") && setOpen(false)}
      >
        {email && <p className="truncate border-b border-parchment/20 py-3 font-sans text-[13px] text-parchment-dim">{email}</p>}
        <div className="divide-y divide-parchment/20">
          <ProBadge />
          <SyncButton />
          <DataVault />
          <ThemeButton />
          <MenuRow icon={Settings2} label="Settings" onClick={() => (window.location.hash = "#settings")} />
          <AccountButton />
        </div>
      </div>
    </div>
  );
}
