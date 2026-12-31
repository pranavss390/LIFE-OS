"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronRight, Keyboard, RotateCcw, Settings2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ask } from "@/components/ui/Feedback";
import { cn } from "@/lib/utils";
import {
  FIXED_SHORTCUTS,
  RESERVED,
  SHORTCUT_ACTIONS,
  TYPING_SHORTCUTS,
  comboFromEvent,
  comboKeys,
  validCombo,
  type Bindings,
} from "./shortcuts";

export function Kbd({ combo, text }: { combo?: string; text?: string }) {
  const keys = text ? [text] : comboKeys(combo ?? "");
  if (!keys.length) return <span className="font-sans text-[13px] italic text-parchment-muted">not set</span>;
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5">
      {keys.map((k, i) => (
        <kbd key={i} className="min-w-[1.4rem] rounded-md border border-b-2 border-parchment/15 bg-obsidian-950 px-1.5 py-0.5 text-center font-mono text-[13px] leading-none text-parchment-dim">
          {k}
        </kbd>
      ))}
    </span>
  );
}

/* ── Compact list in the sidebar's Pinned section ── */

const QUICK = ["h1", "h2", "bullet", "numbered", "todo", "toggle", "callout", "highlight", "jump", "newPage"];

export function ShortcutCard({ bindings, open, setOpen, customise }: { bindings: Bindings; open: boolean; setOpen: (o: boolean) => void; customise: () => void }) {
  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-parchment-dim hover:bg-parchment/[0.05] hover:text-parchment"
      >
        <span>⌨️</span>
        <span className="flex-1">Shortcuts</span>
        {open ? <ChevronDown size={13} className="text-parchment-muted" /> : <ChevronRight size={13} className="text-parchment-muted" />}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mx-1 mb-1 mt-1 p-4 bg-obsidian-700/70">
              <ul className="space-y-1">
                {QUICK.map((id) => {
                  const a = SHORTCUT_ACTIONS.find((x) => x.id === id)!;
                  return (
                    <li key={id} className="font-sans flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-parchment-dim">{a.label}</span>
                      <Kbd combo={bindings[id]} />
                    </li>
                  );
                })}
              </ul>
              <div className="gold-rule my-2" />
              <p className="font-sans eyebrow mb-1 text-[13px]">While typing</p>
              <ul className="grid grid-cols-2 gap-x-2 gap-y-1">
                {TYPING_SHORTCUTS.slice(0, 8).map(([k, l]) => (
                  <li key={k} className="font-sans flex items-center gap-1.5 text-[13px] text-parchment-muted">
                    <Kbd text={k.trim()} /> <span className="truncate">{l.replace(/ \(.*\)/, "")}</span>
                  </li>
                ))}
              </ul>
              <button onClick={customise} className="font-sans mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-parchment/[0.14] py-1.5 text-xs text-gold-light transition hover:bg-gold/10">
                <Settings2 size={12} /> Customise shortcuts
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Full list, with key recording ── */

export function ShortcutsDialog({ open, onClose, custom, setCustom, bindings }: { open: boolean; onClose: () => void; custom: Bindings; setCustom: (b: Bindings) => void; bindings: Bindings }) {
  const [mounted, setMounted] = useState(false);
  const [recording, setRecording] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: string; text: string; bad?: boolean } | null>(null);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) {
      setRecording(null);
      setNote(null);
    }
  }, [open]);

  // listen for the next key combination while recording
  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return setRecording(null);
      if ((e.key === "Backspace" || e.key === "Delete") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setCustom({ ...custom, [recording]: "" });
        setNote({ id: recording, text: "Shortcut removed." });
        return setRecording(null);
      }
      const combo = comboFromEvent(e);
      if (!combo) return; // only a modifier so far
      if (!validCombo(combo)) return setNote({ id: recording, text: "Include Ctrl/⌘ or Alt/⌥, so normal typing isn't caught.", bad: true });
      if (RESERVED.has(combo)) return setNote({ id: recording, text: "Your browser keeps that one for itself. Try another.", bad: true });
      const next = { ...custom, [recording]: combo };
      const clash = SHORTCUT_ACTIONS.find((a) => a.id !== recording && bindings[a.id] === combo);
      if (clash) next[clash.id] = "";
      setCustom(next);
      setNote({ id: recording, text: clash ? `Saved. Removed it from “${clash.label}”.` : "Saved." });
      setRecording(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recording, custom, setCustom, bindings]);

  useEffect(() => {
    if (!open || recording) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, recording, onClose]);

  if (!mounted) return null;
  const groups = ["Blocks", "Format", "Pages"] as const;
  const changed = Object.keys(custom).length > 0;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-label="Keyboard shortcuts"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            className="glass max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-b-none p-6 sm:rounded-2xl"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow mb-1">Notes</p>
                <h2 className="flex items-center gap-2 font-headline text-3xl">
                  <Keyboard size={22} className="text-gold" /> Shortcuts
                </h2>
                <p className="mt-1 text-sm text-parchment-dim">Click a shortcut, then press the keys you want. Backspace removes it, Esc cancels.</p>
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {groups.map((g) => (
                <section key={g} className={g === "Blocks" ? "md:row-span-2" : ""}>
                  <p className="eyebrow mb-2">{g}</p>
                  <ul className="space-y-1">
                    {SHORTCUT_ACTIONS.filter((a) => a.group === g).map((a) => {
                      const rec = recording === a.id;
                      const isCustom = a.id in custom && custom[a.id] !== a.combo;
                      return (
                        <li key={a.id}>
                          <button
                            onClick={() => {
                              setNote(null);
                              setRecording(rec ? null : a.id);
                            }}
                            aria-label={`Change shortcut for ${a.label}`}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm transition",
                              rec ? "border-gold bg-gold/10" : "border-transparent hover:border-parchment/[0.14] hover:bg-parchment/[0.05]",
                            )}
                          >
                            <span className="flex items-center gap-1.5 text-parchment-dim">
                              {a.label}
                              {isCustom && <span className="h-1.5 w-1.5 rounded-full bg-gold" title="Customised" />}
                            </span>
                            {rec ? <span className="font-sans animate-pulse text-xs text-gold-light">Press keys…</span> : <Kbd combo={bindings[a.id]} />}
                          </button>
                          {note?.id === a.id && <p className={cn("font-sans px-2.5 pt-0.5 text-[13px]", note.bad ? "text-oxblood-500" : "text-racing-500")}>{note.text}</p>}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>

            <div className="gold-rule my-5" />
            <div className="grid gap-5 md:grid-cols-2">
              <section>
                <p className="eyebrow mb-2">While typing</p>
                <ul className="space-y-1.5">
                  {TYPING_SHORTCUTS.map(([k, l]) => (
                    <li key={k} className="flex items-center justify-between gap-2 text-sm text-parchment-dim">
                      {l} <Kbd text={k.trim()} />
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <p className="eyebrow mb-2">Always</p>
                <ul className="space-y-1.5">
                  {FIXED_SHORTCUTS.map(([c, l]) => (
                    <li key={c} className="flex items-center justify-between gap-2 text-sm text-parchment-dim">
                      {l} <Kbd combo={c} />
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <p className="font-sans text-[13px] text-parchment-muted">Saved on this device. Shortcuts work while you&apos;re on the Notes page.</p>
              <button
                className="font-sans btn-ghost shrink-0 text-xs"
                disabled={!changed}
                onClick={async () => {
                  if (await ask("Put every shortcut back?", "Your own shortcuts will be replaced by the defaults.", "Put them back", "Keep mine")) {
                    setCustom({});
                    setNote(null);
                  }
                }}
              >
                <RotateCcw size={13} /> Reset to defaults
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
