"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { get, put } from "@/lib/aiStore";
import { onStorageFull } from "@/lib/shape";

/**
 * Sepra's own "Undo" bar and "are you sure" box. <Feedback /> sits once in the Shell;
 * call undoBar(), dropItem() and ask() from anywhere.
 */

interface Undo {
  key: number;
  text: string;
  undo: () => void;
}
export interface Choice {
  label: string;
  value: string;
}
interface Question {
  title: string;
  detail?: string;
  /** the first is the main button; closing the box answers "" */
  choices: Choice[];
  cancel: string;
  /** asks for a line of text instead: its label and what is in the box to begin with */
  field?: { label: string; value: string };
  answer: (value: string) => void;
}

const SHOW_MS = 8000;
let count = 0;
let tellUndo: ((u: Undo) => void) | null = null;
let tellAsk: ((q: Question) => void) | null = null;

/** Say what just happened, with a way back. Several in a row can be undone one after another. */
export function undoBar(text: string, undo: () => void) {
  tellUndo?.({ key: ++count, text, undo });
}

/**
 * Take an item out of a saved list and offer it back. It works on storage, not on the page's
 * own state, so Undo still works after moving to another section.
 */
export function dropItem<T extends { id: string }>(key: string, id: string, name: string, also?: { undone?: () => void }) {
  const all = get<T[]>(key, []);
  const at = all.findIndex((x) => x.id === id);
  if (at < 0) return;
  const item = all[at];
  put(key, all.filter((x) => x.id !== id));
  undoBar(`Deleted “${name}”`, () => {
    putBack(key, item, at);
    also?.undone?.();
  });
}

/** Return an item to a saved list, near where it was. */
export function putBack<T extends { id: string }>(key: string, item: T, at = Infinity) {
  const now = get<T[]>(key, []);
  if (now.some((x) => x.id === item.id)) return;
  put(key, [...now.slice(0, at), item, ...now.slice(at)]);
}

/** Ask with several answers; "" means the box was closed. */
export function choose(title: string, choices: Choice[], detail?: string, cancel = "Cancel"): Promise<string> {
  return new Promise((resolve) => {
    if (tellAsk) tellAsk({ title, detail, choices, cancel, answer: resolve });
    else resolve("");
  });
}

/** Ask for a line of text; null means the box was closed. */
export function askText(title: string, label: string, value = "", save = "Save"): Promise<string | null> {
  return new Promise((resolve) => {
    if (tellAsk) tellAsk({ title, choices: [{ label: save, value: "yes" }], cancel: "Cancel", field: { label, value }, answer: (v) => resolve(v ? v.slice(1) : null) });
    else resolve(null);
  });
}

/** Ask before something that can't be undone. */
export const ask = async (title: string, detail?: string, yes = "Delete", no = "Keep it") => (await choose(title, [{ label: yes, value: "yes" }], detail, no)) === "yes";

/** The assistant's question: its first line is the title, the rest the details. */
export function askAssistant(question: string) {
  const [title, ...rest] = question.split("\n");
  return ask(title, rest.join("\n").trim() || undefined, "Yes, do it", "No, leave it");
}

export function Feedback() {
  const [undos, setUndos] = useState<Undo[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [held, setHeld] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [unsaved, setUnsaved] = useState(0);
  const top = undos[undos.length - 1];

  useEffect(() => {
    setMounted(true);
    tellUndo = (u) => setUndos((all) => [...all, u].slice(-10));
    tellAsk = (q) => setQuestions((all) => [...all, q]);
    return () => {
      tellUndo = null;
      tellAsk = null;
    };
  }, []);

  useEffect(() => onStorageFull(setUnsaved), []);

  // The bar waits while it is pointed at or focused
  useEffect(() => {
    if (!top || held) return;
    const t = setTimeout(() => setUndos([]), SHOW_MS);
    return () => clearTimeout(t);
  }, [top, held]);

  if (!mounted) return null;
  const q = questions[0];
  return createPortal(
    <>
      {unsaved > 0 && (
        <div role="alert" className="fixed inset-x-0 top-[var(--nav-h)] z-[60] bg-gold px-4 py-3 font-sans text-[15px] font-semibold text-obsidian sm:px-6">
          <p className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-1">
            <span>Your last change is not saved, because this device has no room left. Keep this page open.</span>
            <a href="#command-settings" className="py-1 underline underline-offset-4">
              Back up or clear space
            </a>
          </p>
        </div>
      )}
      <div className="above-bar pointer-events-none fixed left-4 right-20 z-[90] flex sm:left-20 sm:justify-center" role="status">
        <AnimatePresence>
          {top && (
            <motion.div
              key="undo"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8, transition: { duration: 0.12 } }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto flex min-h-[48px] w-full items-center bg-parchment pl-4 font-sans text-[14.5px] font-semibold text-obsidian sm:w-auto sm:min-w-[320px] sm:max-w-[520px]"
              onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
              onPointerLeave={() => setHeld(false)}
              onFocus={() => setHeld(true)}
              onBlur={() => setHeld(false)}
            >
              <span className="line-clamp-2 min-w-0 flex-1 break-words py-2">{top.text}</span>
              <button
                type="button"
                className="min-h-[48px] shrink-0 px-4 underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold"
                onClick={() => {
                  top.undo();
                  setHeld(false);
                  setUndos((all) => all.filter((u) => u.key !== top.key));
                }}
              >
                Undo
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {q && (
        <AskBox
          key={questions.length}
          q={q}
          onClose={(value) => {
            setQuestions((all) => all.slice(1));
            q.answer(value);
          }}
        />
      )}
    </>,
    document.body,
  );
}

function AskBox({ q, onClose }: { q: Question; onClose: (value: string) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const safe = useRef<HTMLButtonElement>(null);
  const line = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(q.field?.value ?? "");
  // A real dialog keeps the focus inside, sits above everything and gives the focus back after
  useEffect(() => {
    const el = box.current;
    el?.showModal();
    if (line.current) line.current.select();
    else safe.current?.focus();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={box}
      aria-labelledby="ask-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose("");
      }}
      // Esc closes this box only, not the page or menu under it
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && onClose("")}
      className="m-auto w-[min(440px,calc(100vw-2rem))] border-[1.5px] border-parchment bg-obsidian p-0 text-parchment backdrop:bg-black/60"
    >
      <div className="p-5">
        <h2 id="ask-title" className="break-words font-headline text-[24px] leading-[1.1]">
          {q.title}
        </h2>
        {q.detail && <p className="mt-2 max-h-[40vh] overflow-y-auto whitespace-pre-line break-words text-[16px] text-parchment-dim">{q.detail}</p>}
        {q.field && (
          <form
            id="ask-text"
            className="mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              onClose(`=${text}`);
            }}
          >
            <input ref={line} className="input" aria-label={q.field.label} placeholder={q.field.label} value={text} onChange={(e) => setText(e.target.value)} />
          </form>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          {q.choices.map((c, i) => (
            <button key={c.value} type={q.field ? "submit" : "button"} form={q.field && "ask-text"} className={i ? "btn-ghost" : "btn-gold"} onClick={q.field ? undefined : () => onClose(c.value)}>
              {c.label}
            </button>
          ))}
          <button ref={safe} type="button" className="btn-ghost" onClick={() => onClose("")}>
            {q.cancel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
