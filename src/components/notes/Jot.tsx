"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useInbox } from "./jottings";

/** Write a thought down from any page. It waits in the Notes inbox. */
export function JotButton() {
  const { add } = useInbox();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [saved, setSaved] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 5000);
    return () => clearTimeout(t);
  }, [saved]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const save = () => {
    if (!text.trim()) return;
    add(text);
    setText("");
    setSaved(true);
    close();
  };

  return (
    <>
      <button ref={button} type="button" onClick={() => setOpen(true)} className="flex h-10 items-center gap-1.5 px-2 font-sans text-[14px] font-semibold text-parchment transition-colors hover:text-gold">
        <Plus size={16} /> Jot
      </button>
      {typeof document !== "undefined" &&
        createPortal(
          <>
            <AnimatePresence>
              {open && (
                <motion.div
                  className="fixed inset-0 z-[80] flex items-start justify-center bg-black/60 px-4 pt-[14vh]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  onClick={close}
                >
                  <div role="dialog" aria-modal="true" aria-labelledby="jot-title" className="w-full max-w-lg border-[1.5px] border-parchment bg-obsidian p-5" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && close()}>
                    <div className="mb-3 flex items-center justify-between">
                      <h2 id="jot-title" className="font-display text-[24px] font-extrabold leading-none">
                        Jot something down
                      </h2>
                      <button type="button" className="icon-btn" aria-label="Close" onClick={close}>
                        <X size={18} />
                      </button>
                    </div>
                    <textarea
                      autoFocus
                      aria-label="Your note"
                      className="input min-h-[120px] resize-y text-[17px]"
                      placeholder="A thought, a citation, an errand…"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
                      }}
                    />
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <p className="font-sans text-[13px] text-parchment-muted">Goes to your Notes inbox. Ctrl or ⌘ + Enter saves.</p>
                      <button type="button" className="btn-gold shrink-0" onClick={save} disabled={!text.trim()}>
                        Save
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {saved && (
              <p role="status" className="fixed left-1/2 top-20 z-[80] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap border-[1.5px] border-parchment bg-obsidian px-4 py-2.5 font-sans text-[14px] font-semibold">
                <Check size={15} className="text-racing-500" /> Saved.
                <a href="#notes-inbox" className="text-gold underline underline-offset-4" onClick={() => setSaved(false)}>
                  Open the inbox
                </a>
              </p>
            )}
          </>,
          document.body,
        )}
    </>
  );
}
