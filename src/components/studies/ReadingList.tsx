"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Minus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useLocalStorage } from "@/hooks/useLocalStorage";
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

export const READING_SEED: Reading[] = [
  { id: "r1", title: "Contracts: Cases & Doctrine", author: "Barnett & Oman", kind: "Casebook", current: 212, total: 1120 },
  { id: "r2", title: "The Path of the Law", author: "O. W. Holmes Jr.", kind: "Article", current: 18, total: 24 },
  { id: "r3", title: "Commentaries on the Laws of England, Bk. I", author: "W. Blackstone", kind: "Treatise", current: 40, total: 485 },
  { id: "r4", title: "Prosser and Keeton on Torts", author: "Keeton et al.", kind: "Textbook", current: 0, total: 1286 },
];

export function ReadingList() {
  const [items, setItems] = useLocalStorage<Reading[]>("reading", READING_SEED);
  const [draft, setDraft] = useState({ title: "", author: "", kind: "Textbook" as Kind, total: "" });
  const [adding, setAdding] = useState(false);

  const setPage = (id: string, page: number) =>
    setItems((all) => all.map((r) => (r.id === id ? { ...r, current: Math.max(0, Math.min(r.total, page)) } : r)));

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(draft.total);
    if (!draft.title.trim() || !total) return;
    setItems((all) => [...all, { id: uid(), title: draft.title.trim(), author: draft.author.trim(), kind: draft.kind, current: 0, total }]);
    setDraft({ title: "", author: "", kind: "Textbook", total: "" });
    setAdding(false);
  };

  const totalPages = items.reduce((s, r) => s + r.total, 0);
  const readPages = items.reduce((s, r) => s + r.current, 0);

  return (
    <Panel
      eyebrow={`${readPages.toLocaleString()} of ${totalPages.toLocaleString()} pages`}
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
            <div className="mb-4 grid gap-2 rounded-xl border border-parchment/10 bg-obsidian-950/40 p-3 sm:grid-cols-2">
              <input autoFocus className="input sm:col-span-2" placeholder="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <input className="input" placeholder="Author" value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} />
              <div className="flex gap-2">
                <select className="input" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Kind })}>
                  {(["Textbook", "Article", "Treatise", "Casebook"] as Kind[]).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <input type="number" className="input w-24" placeholder="Pages" value={draft.total} onChange={(e) => setDraft({ ...draft, total: e.target.value })} />
              </div>
              <button className="btn-gold sm:col-span-2" type="submit">
                Add to shelf
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {items.length === 0 ? (
        <Empty>The shelf is bare.</Empty>
      ) : (
        <ul className="space-y-4">
          {items.map((r) => {
            const pct = r.total ? r.current / r.total : 0;
            const done = pct >= 1;
            return (
              <li key={r.id} className="group">
                <div className="mb-1.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-[17px] leading-tight">{r.title}</p>
                    <p className="text-xs text-parchment-muted">
                      {r.author} · <span className="text-gold/70">{r.kind}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button className="icon-btn h-7 w-7" aria-label="Back 10 pages" onClick={() => setPage(r.id, r.current - 10)}>
                      <Minus size={13} />
                    </button>
                    <input
                      type="number"
                      className="input w-16 px-1.5 py-1 text-center text-xs tabular"
                      value={r.current}
                      onChange={(e) => setPage(r.id, Number(e.target.value) || 0)}
                    />
                    <span className="text-xs tabular text-parchment-muted">/ {r.total}</span>
                    <button className="icon-btn h-7 w-7" aria-label="Forward 10 pages" onClick={() => setPage(r.id, r.current + 10)}>
                      <Plus size={13} />
                    </button>
                    <button
                      className="icon-btn h-7 w-7 transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                      aria-label="Remove"
                      onClick={() => setItems((all) => all.filter((x) => x.id !== r.id))}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <ProgressBar value={pct} tone={done ? "green" : "gold"} />
                  <span className="w-10 text-right text-[13px] tabular text-parchment-muted">{Math.round(pct * 100)}%</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
