"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Feather, Pin, Trash2 } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { cn, uid } from "@/lib/utils";

interface Note {
  id: string;
  text: string;
  createdAt: string;
  pinned: boolean;
}

export function QuickCapture() {
  const [notes, setNotes] = useLocalStorage<Note[]>("notes", [
    {
      id: "n1",
      text: "Ask Prof. about the mailbox rule's application to email acceptance.",
      createdAt: new Date().toISOString(),
      pinned: true,
    },
  ]);
  const [text, setText] = useState("");

  const save = () => {
    if (!text.trim()) return;
    setNotes((n) => [{ id: uid(), text: text.trim(), createdAt: new Date().toISOString(), pinned: false }, ...n]);
    setText("");
  };

  const sorted = [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));

  return (
    <Panel title="Quick Capture" eyebrow="Commonplace book" icon={Feather} delay={0.1} tone="green">
      <textarea
        className="input min-h-[84px] resize-none font-serif text-base"
        placeholder="A thought, a citation, an errand… (⌘/Ctrl + Enter to save)"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
        }}
      />
      <div className="mt-2 flex justify-end">
        <button className="btn-gold" onClick={save} disabled={!text.trim()}>
          Inscribe
        </button>
      </div>
      <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
        {sorted.length === 0 ? (
          <Empty>The page is blank.</Empty>
        ) : (
          <AnimatePresence initial={false}>
            {sorted.map((n) => (
              <motion.div
                key={n.id}
                layout
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                className={cn(
                  "group rounded-lg border px-3 py-2",
                  n.pinned ? "border-gold/30 bg-gold/[0.04]" : "border-parchment/[0.08] bg-obsidian-950/30",
                )}
              >
                <p className="whitespace-pre-wrap font-serif text-[15px] leading-snug text-parchment">{n.text}</p>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-[10px] tabular text-parchment-muted" suppressHydrationWarning>
                    {new Date(n.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                  </span>
                  <div className="flex opacity-0 transition group-hover:opacity-100">
                    <button
                      className={cn("icon-btn h-6 w-6", n.pinned && "text-gold")}
                      aria-label="Pin note"
                      onClick={() => setNotes((all) => all.map((x) => (x.id === n.id ? { ...x, pinned: !x.pinned } : x)))}
                    >
                      <Pin size={12} />
                    </button>
                    <button
                      className="icon-btn h-6 w-6"
                      aria-label="Delete note"
                      onClick={() => setNotes((all) => all.filter((x) => x.id !== n.id))}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </Panel>
  );
}
