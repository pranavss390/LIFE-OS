"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { askText } from "@/components/ui/Feedback";
import { downloadBackup } from "@/lib/backup";
import { clearDevice } from "@/lib/deviceOwner";
import { sb } from "@/lib/supabase";
import { useAuth } from "./Auth";

/** Deletes the account and what is kept for it, after the person types their own address. */
export function DeleteAccount() {
  const { email, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const go = async () => {
    setError("");
    const typed = await askText("Delete your account and every entry in it? This can't be undone.", `Type ${email} to go ahead`, "", "Delete my account");
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== email) return setError("That isn't the address of this account, so nothing was deleted.");
    setBusy(true);
    const { error: e } = await sb().rpc("delete_my_account");
    if (e) {
      setBusy(false);
      return setError(
        e.message.includes("owner_account")
          ? "This account runs Sepra, so it can't be deleted here."
          : e.code === "PGRST202"
            ? "Deleting accounts isn't switched on yet. Nothing was deleted."
            : "The server couldn't be reached, so nothing was deleted. Check your connection and try again.",
      );
    }
    await signOut();
    clearDevice();
    window.location.replace(window.location.pathname);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" className="btn-oxblood min-h-11" disabled={busy} onClick={go}>
          {busy && <Loader2 size={15} className="animate-spin" />} Delete my account
        </button>
        <button type="button" className="link min-h-11" onClick={() => downloadBackup()}>
          Download a backup first
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-[16px] text-oxblood-500">
          {error}
        </p>
      )}
    </div>
  );
}
