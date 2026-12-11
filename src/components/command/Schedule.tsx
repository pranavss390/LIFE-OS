"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { cn, formatTime12, toMinutes, uid } from "@/lib/utils";

export type Category = "study" | "body" | "mind" | "admin";

export interface Block {
  id: string;
  start: string;
  end: string;
  title: string;
  category: Category;
}

export const CATEGORY: Record<Category, { label: string; dot: string; bar: string }> = {
  study: { label: "Study", dot: "bg-gold", bar: "border-l-gold" },
  body: { label: "Body", dot: "bg-racing-500", bar: "border-l-racing-500" },
  mind: { label: "Mind", dot: "bg-parchment-dim", bar: "border-l-parchment-dim" },
  admin: { label: "Admin", dot: "bg-oxblood-500", bar: "border-l-oxblood-500" },
};

export const SCHEDULE_SEED: Block[] = [
  { id: "b1", start: "06:30", end: "07:00", title: "Morning meditation & journal", category: "mind" },
  { id: "b2", start: "07:15", end: "08:30", title: "Push day — chest & shoulders", category: "body" },
  { id: "b3", start: "09:00", end: "11:30", title: "Contracts reading — offer & acceptance", category: "study" },
  { id: "b4", start: "13:00", end: "14:00", title: "Brief three torts cases", category: "study" },
  { id: "b5", start: "17:30", end: "18:00", title: "Correspondence & errands", category: "admin" },
  { id: "b6", start: "21:30", end: "22:00", title: "Evening review", category: "mind" },
];

export function Schedule() {
  const [blocks, setBlocks] = useLocalStorage<Block[]>("schedule", SCHEDULE_SEED);
  const [draft, setDraft] = useState({ start: "09:00", end: "10:00", title: "", category: "study" as Category });
  const [adding, setAdding] = useState(false);
  const now = useNow(30_000);
  const nowMin = now ? now.getHours() * 60 + now.getMinutes() : -1;

  const sorted = [...blocks].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim() || toMinutes(draft.end) <= toMinutes(draft.start)) return;
    setBlocks((b) => [...b, { id: uid(), ...draft, title: draft.title.trim() }]);
    setDraft((d) => ({ ...d, title: "" }));
    setAdding(false);
  };

  return (
    <Panel
      title="Order of the Day"
      eyebrow="Time-blocked schedule"
      icon={CalendarClock}
      className="h-full"
      action={
        <button className="btn-ghost" onClick={() => setAdding((a) => !a)}>
          <Plus size={15} /> Block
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
            className="mb-4 overflow-hidden"
          >
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-gold/15 bg-obsidian-950/40 p-3 sm:grid-cols-[1fr_auto_auto_auto_auto]">
              <input
                autoFocus
                className="input col-span-2 sm:col-span-1"
                placeholder="What will you give this hour to?"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
              <input type="time" className="input" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
              <input type="time" className="input" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
              <select
                className="input"
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value as Category })}
              >
                {Object.entries(CATEGORY).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
              <button className="btn-gold" type="submit">
                Add
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {sorted.length === 0 ? (
        <Empty>An unwritten day. Add your first block.</Empty>
      ) : (
        <ol className="relative space-y-2 before:absolute before:bottom-2 before:left-[68px] before:top-2 before:w-px before:bg-gold/10">
          <AnimatePresence initial={false}>
            {sorted.map((b) => {
              const s = toMinutes(b.start);
              const e = toMinutes(b.end);
              const live = nowMin >= s && nowMin < e;
              const past = nowMin >= e;
              const progress = live ? (nowMin - s) / (e - s) : 0;
              return (
                <motion.li
                  key={b.id}
                  layout
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  className="group relative grid grid-cols-[60px_1fr] items-stretch gap-4"
                >
                  <div className="pt-2 text-right text-[11px] tabular text-parchment-muted">
                    {formatTime12(b.start)}
                  </div>
                  <span
                    className={cn(
                      "absolute left-[64px] top-3 h-2 w-2 rounded-full ring-4 ring-obsidian",
                      CATEGORY[b.category].dot,
                      live && "animate-pulse",
                    )}
                  />
                  <div
                    className={cn(
                      "relative ml-3 overflow-hidden rounded-lg border border-l-2 border-gold/10 px-3 py-2 transition",
                      CATEGORY[b.category].bar,
                      live ? "border-gold/30 bg-racing-700/25 shadow-glow" : "bg-white/[0.015]",
                      past && "opacity-45",
                    )}
                  >
                    {live && (
                      <motion.div
                        className="absolute inset-y-0 left-0 bg-gold/[0.06]"
                        initial={false}
                        animate={{ width: `${progress * 100}%` }}
                      />
                    )}
                    <div className="relative flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className={cn("truncate text-sm", past && "line-through decoration-gold/30")}>{b.title}</p>
                        <p className="text-[11px] tabular text-parchment-muted">
                          {formatTime12(b.start)} – {formatTime12(b.end)} · {CATEGORY[b.category].label}
                          {live && <span className="ml-2 text-gold">● now</span>}
                        </p>
                      </div>
                      <button
                        className="icon-btn opacity-0 group-hover:opacity-100"
                        aria-label="Delete block"
                        onClick={() => setBlocks((all) => all.filter((x) => x.id !== b.id))}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      )}
    </Panel>
  );
}
