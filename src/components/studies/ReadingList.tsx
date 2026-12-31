"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Minus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { NumberInput } from "@/components/ui/NumberInput";
import { dropItem } from "@/components/ui/Feedback";
import { uid } from "@/lib/utils";

export type Kind = "Textbook" | "Article" | "Treatise" | "Casebook";
export interface Reading {
  id: string;
  title: string;
  author: string;
  kind: Kind;
  current: number;
  total: number;
}


export function ReadingList() {
  const [items, setItems] = useLocalStorage<Reading[]>("reading", []);
  const [draft, setDraft] = useState({ title: "", author: "", kind: "Textbook" as Kind, total: "" });
  const [adding, setAdding] = useState(false);

  const setPage = (id: string, page: number) =>
    setItems((all) => all.map((r) => (r.id === id ? { ...r, current: Math.max(0, Math.min(r.total, page)) } : r)));

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Math.round(Number(draft.total));
    if (!draft.title.trim() || !(total > 0)) return;
    setItems((all) => [...all, { id: uid(), title: draft.title.trim(), author: draft.author.trim(), kind: draft.kind, current: 0, total }]);
    setDraft({ title: "", author: "", kind: "Textbook", total: "" });
    setAdding(false);
  };

  return (
    <Panel
      eyebrow="Ten pages at a time, or type the page you reached"
      icon={BookOpen}
      delay={0.1}
      action={
        <button className="btn-ghost" onClick={() => setAdding((a) => !a)}>
          <Plus size={15} /> Add
        </button>
      }
    >
      <AnimatePresence initial={false}>
        {adding && (
          <motion.form
            onSubmit={add}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mb-4 grid gap-2 p-5 sm:grid-cols-2 bg-obsidian-700/70">
              <input autoFocus className="input sm:col-span-2" placeholder="Title" aria-label="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <input className="input" placeholder="Author" aria-label="Author" value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} />
              <div className="flex gap-2">
                <select className="input" aria-label="Kind" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Kind })}>
                  {(["Textbook", "Article", "Treatise", "Casebook"] as Kind[]).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <input type="number" min={1} step={1} className="input w-24" placeholder="Pages" aria-label="Pages" value={draft.total} onChange={(e) => setDraft({ ...draft, total: e.target.value })} />
              </div>
              <button className="btn-gold sm:col-span-2" type="submit">
                Add to shelf
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {items.length === 0 ? (
        adding ? null : (
          <Empty art="shelf" title="Your shelf is empty." action={{ label: "Add your first book", onClick: () => setAdding(true) }}>
            Add a book or article and Sepra keeps your place, page by page.
          </Empty>
        )
      ) : (
        <ul className="space-y-8">
          {items.map((r) => {
            const pct = r.total ? r.current / r.total : 0;
            return (
              <li key={r.id} className="group grid grid-cols-[1fr_auto] items-end gap-x-6 gap-y-2.5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_auto_84px] md:items-center">
                <div className="min-w-0">
                  <p className="text-[21px] leading-tight md:text-[23px]">{r.title}</p>
                  <p className="mt-1 font-sans text-[14px] text-parchment-dim">{[r.author, r.kind].filter(Boolean).join(", ")}</p>
                </div>
                <span className="text-right font-headline text-[34px] leading-none md:order-4 md:text-[40px]">{Math.round(pct * 100)}%</span>
                <ProgressBar value={pct} tone={pct >= 1 ? "green" : "gold"} className="col-span-2 h-9 md:order-2 md:col-span-1" />
                <div className="col-span-2 flex items-center gap-1 md:order-3 md:col-span-1">
                  <button className="icon-btn" aria-label="Back 10 pages" onClick={() => setPage(r.id, r.current - 10)}>
                    <Minus size={15} />
                  </button>
                  <NumberInput min={0} max={r.total} aria-label={`Page reached in ${r.title}`} className="input w-16 px-1.5 py-1 text-center font-sans text-[15px] tabular" value={r.current} onChange={(n) => setPage(r.id, n)} />
                  <span className="whitespace-nowrap font-sans text-[14px] tabular text-parchment-dim">of {r.total}</span>
                  <button className="icon-btn" aria-label="Forward 10 pages" onClick={() => setPage(r.id, r.current + 10)}>
                    <Plus size={15} />
                  </button>
                  <button className="icon-btn transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0" aria-label="Remove" onClick={() => dropItem("reading", r.id, r.title)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
