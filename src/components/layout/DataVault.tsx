"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ClipboardCopy, Download, HardDrive, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSync } from "@/components/sync/Sync";
import { useAuth } from "@/components/auth/Auth";

/**
 * Everything Sepra OS stores lives in this browser's localStorage under "lifeos:".
 * There is no server: this panel lets each person back up, restore or erase
 * their own data, and asks the browser not to evict it.
 */
const PREFIX = "lifeos:";

function collect() {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    // API keys stay out of backup files, which tend to get shared around
    if (!k || !k.startsWith(PREFIX) || k.startsWith(PREFIX + "ai-")) continue;
    try {
      data[k.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(k) ?? "null");
    } catch {
      data[k.slice(PREFIX.length)] = localStorage.getItem(k);
    }
  }
  return { app: "sepra-os", version: 1, exportedAt: new Date().toISOString(), data };
}

function sizeOf() {
  let bytes = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(PREFIX)) bytes += k.length + (localStorage.getItem(k)?.length ?? 0);
  }
  return bytes * 2; // UTF-16
}

export function DataVault({ asText }: { asText?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const { active: syncing, syncNow } = useSync();
  const { cloud } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);
  const [stats, setStats] = useState({ keys: 0, bytes: 0 });
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setMounted(true), []);

  // Ask the browser to keep our storage even under disk pressure (silently; no prompt in most browsers).
  useEffect(() => {
    navigator.storage?.persisted?.().then(async (p) => {
      if (!p && navigator.storage?.persist) p = await navigator.storage.persist();
      setPersisted(p);
    }).catch(() => setPersisted(null));
  }, []);

  useEffect(() => {
    if (!open) return;
    try {
      setStats({ keys: Object.keys(collect().data).length, bytes: sizeOf() });
    } catch {
      setStats({ keys: 0, bytes: 0 });
    }
    setMsg(null);
    setConfirmErase(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const flash = (ok: boolean, text: string) => setMsg({ ok, text });

  const download = () => {
    try {
      const blob = new Blob([JSON.stringify(collect(), null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `sepra-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      localStorage.setItem(PREFIX + "last-backup", JSON.stringify(new Date().toISOString()));
      flash(true, "Backup downloaded. Keep it somewhere safe — iCloud, Drive, email to yourself.");
    } catch {
      flash(false, "Your browser blocked the download. Use “Copy backup” instead.");
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(collect()));
      flash(true, "Backup copied. Paste it into a note or email to keep it.");
    } catch {
      flash(false, "Couldn't reach the clipboard here.");
    }
  };

  const restore = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      if (!["life-os", "sepra-os"].includes(parsed?.app) || typeof parsed.data !== "object") throw new Error("not a Sepra OS backup");
      Object.entries(parsed.data as Record<string, unknown>).forEach(([k, v]) => localStorage.setItem(PREFIX + k, JSON.stringify(v)));
      flash(true, `Restored ${Object.keys(parsed.data).length} collections. Reloading…`);
      setTimeout(() => window.location.reload(), 900);
    } catch (e) {
      flash(false, `That file couldn't be restored (${e instanceof Error ? e.message : "invalid file"}).`);
    }
  };

  const erase = () => {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX) && ![PREFIX + "theme", PREFIX + "pro-license", PREFIX + "pro-seen"].includes(k)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
    flash(true, syncing ? "All entries erased. Syncing, then reloading…" : "All entries erased from this device. Reloading…");
    if (syncing) syncNow();
    setTimeout(() => window.location.reload(), syncing ? 2500 : 900);
  };

  let lastBackup: string | null = null;
  try {
    lastBackup = mounted ? JSON.parse(localStorage.getItem(PREFIX + "last-backup") ?? "null") : null;
  } catch {}

  return (
    <>
      {asText ? (
        <button onClick={() => setOpen(true)} className="btn-ghost">
          Open Data Vault: back up, restore or erase
        </button>
      ) : (
      <button
        onClick={() => setOpen(true)}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-gold/25 bg-obsidian-950/50 text-gold transition hover:border-gold/60"
        aria-label="Your data"
        title="Your data · backup & restore"
      >
        <HardDrive size={14} />
      </button>
      )}

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 sm:items-center sm:p-6"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setOpen(false)}
              >
                <motion.div
                  role="dialog"
                  aria-label="Your data"
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 30 }}
                  transition={{ type: "spring", stiffness: 260, damping: 30 }}
                  className="glass max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-b-none p-6 sm:rounded-2xl"
                >
                  <div className="mb-4 flex items-start justify-between">
                    <div>
                      <p className="eyebrow mb-1">The strongroom</p>
                      <h2 className="font-display text-3xl">Your data</h2>
                    </div>
                    <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">
                      <X size={18} />
                    </button>
                  </div>

                  <div className="rounded-xl border border-racing-500/40 bg-racing-700/20 p-4 text-sm leading-relaxed">
                    {syncing ? (
                      <>
                        <p className="flex items-center gap-2 font-medium text-parchment">
                          <ShieldCheck size={16} className="text-gold" /> Synced to your account
                        </p>
                        <p className="mt-1 text-parchment-dim">
                          Everything you write is saved in this browser and copied to your Sepra OS account, so it appears wherever you sign in.
                          Only your account can read it. A backup file is still a good idea.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="flex items-center gap-2 font-medium text-parchment">
                          <ShieldCheck size={16} className="text-gold" /> Private to this device
                        </p>
                        <p className="mt-1 text-parchment-dim">
                          Everything you write stays in this browser. Nothing is uploaded and no one else can see it — which also means it
                          can&apos;t follow you to another device, and clearing your browser data erases it. Keep a backup.
                          {cloud && " Pro syncs it across your devices."}
                        </p>
                      </>
                    )}
                  </div>

                  <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-parchment/[0.08] p-2.5">
                      <dt className="text-[10px] text-parchment-muted">Collections</dt>
                      <dd className="font-display text-xl tabular">{stats.keys}</dd>
                    </div>
                    <div className="rounded-lg border border-parchment/[0.08] p-2.5">
                      <dt className="text-[10px] text-parchment-muted">Size</dt>
                      <dd className="font-display text-xl tabular">{(stats.bytes / 1024).toFixed(1)} KB</dd>
                    </div>
                    <div className="rounded-lg border border-parchment/[0.08] p-2.5">
                      <dt className="text-[10px] text-parchment-muted">Last backup</dt>
                      <dd className="font-display text-base tabular">{lastBackup ? new Date(lastBackup).toLocaleDateString() : "Never"}</dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-[11px] text-parchment-muted">
                    Protected storage:{" "}
                    {persisted === null ? "not supported by this browser" : persisted ? "on — the browser won't clear it to save space" : "not granted — back up regularly"}
                  </p>

                  <div className="mt-5 grid gap-2 sm:grid-cols-2">
                    <button className="btn-gold" onClick={download}>
                      <Download size={15} /> Download backup
                    </button>
                    <button className="btn-ghost border-parchment/[0.14]" onClick={copy}>
                      <ClipboardCopy size={15} /> Copy backup
                    </button>
                    <button className="btn-green sm:col-span-2" onClick={() => fileRef.current?.click()}>
                      <Upload size={15} /> Restore from a backup file
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void restore(f);
                        e.target.value = "";
                      }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] text-parchment-muted">Restoring merges the backup into this device, replacing any collection it contains.</p>

                  <div className="mt-5 border-t border-parchment/[0.08] pt-4">
                    {confirmErase ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm text-oxblood-500">{syncing ? "Erase every entry on this device and in your synced account? This can't be undone." : "Erase every entry on this device? This can't be undone."}</span>
                        <div className="flex gap-2">
                          <button className="btn-ghost" onClick={() => setConfirmErase(false)}>
                            Cancel
                          </button>
                          <button className="btn-oxblood" onClick={erase}>
                            Erase
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button className="btn-ghost text-xs text-parchment-muted" onClick={() => setConfirmErase(true)}>
                        <Trash2 size={13} /> Erase all data on this device
                      </button>
                    )}
                  </div>

                  <AnimatePresence>
                    {msg && (
                      <motion.p
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className={`mt-4 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${msg.ok ? "border-gold/30 text-gold-light" : "border-oxblood-500/50 text-oxblood-500"}`}
                      >
                        {msg.ok && <Check size={15} className="mt-0.5 shrink-0" />}
                        {msg.text}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
