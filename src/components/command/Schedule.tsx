"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, Check, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { cn, dayKey, formatTime12, toMinutes, uid } from "@/lib/utils";
import { addDays, blocksOn, CATEGORY, DAY_LONG, DAY_SHORT, prettyDate, repeatLabel, SCHEDULE_SEED, WEEK_ORDER, weekdayOf, type Block, type Category } from "@/lib/plan";

export { CATEGORY, SCHEDULE_SEED };
export type { Block, Category };

/** The date the Day view shows. Kept for the tab only, so jumping from the week grid lands on the right day. */
const PICK = "sepra-plan-date";
export const pickDate = (key: string) => {
  try {
    sessionStorage.setItem(PICK, key);
  } catch {}
};

type Repeat = "date" | "daily" | "weekdays" | "pick";

/** The "add a block" form, shared by the Day and Week views. */
export function BlockForm({ date, onAdd, onClose }: { date: string; onAdd: (b: Block) => void; onClose: () => void }) {
  const [d, setD] = useState({ start: "09:00", end: "10:00", title: "", category: "study" as Category, place: "" });
  const [repeat, setRepeat] = useState<Repeat>("date");
  const [days, setDays] = useState<number[]>([weekdayOf(date)]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!d.title.trim() || toMinutes(d.end) <= toMinutes(d.start)) return;
    const b: Block = { id: uid(), start: d.start, end: d.end, title: d.title.trim(), category: d.category };
    if (d.place.trim()) b.place = d.place.trim();
    if (repeat === "date") b.date = date;
    else if (repeat === "weekdays") b.days = [1, 2, 3, 4, 5];
    else if (repeat === "pick") b.days = days.length ? days : [weekdayOf(date)];
    onAdd(b);
    onClose();
  };
  return (
    <form onSubmit={submit} className="mb-4 rounded-xl border border-parchment/10 bg-obsidian-950/40 p-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <input autoFocus className="input col-span-2 sm:col-span-1" placeholder="What will you give this hour to?" aria-label="Block title" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        <input type="time" className="input" aria-label="Start" value={d.start} onChange={(e) => setD({ ...d, start: e.target.value })} />
        <input type="time" className="input" aria-label="End" value={d.end} onChange={(e) => setD({ ...d, end: e.target.value })} />
        <select className="input" aria-label="Category" value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as Category })}>
          {Object.entries(CATEGORY).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-parchment-muted">Repeats:</span>
        {(
          [
            ["date", `${prettyDate(date)} only`],
            ["daily", "Every day"],
            ["weekdays", "Mon–Fri"],
            ["pick", "Pick days"],
          ] as [Repeat, string][]
        ).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setRepeat(k)} className={cn("rounded-full border px-2.5 py-1 transition", repeat === k ? "border-gold bg-gold/15 text-gold-light" : "border-parchment/10 text-parchment-dim hover:border-gold/40")}>
            {l}
          </button>
        ))}
      </div>
      {repeat === "pick" && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {WEEK_ORDER.map((n) => (
            <button key={n} type="button" aria-pressed={days.includes(n)} onClick={() => setDays((a) => (a.includes(n) ? a.filter((x) => x !== n) : [...a, n]))} className={cn("h-8 w-11 rounded-md border text-xs transition", days.includes(n) ? "border-gold bg-gold/15 text-gold-light" : "border-parchment/10 text-parchment-dim")}>
              {DAY_SHORT[n]}
            </button>
          ))}
        </div>
      )}
      <div className="mt-2 flex gap-2">
        <input className="input" placeholder="Place or room (optional)" aria-label="Place" value={d.place} onChange={(e) => setD({ ...d, place: e.target.value })} />
        <button className="btn-gold" type="submit">
          Add
        </button>
      </div>
    </form>
  );
}

/** Remove one block: for a repeating one, either just this date or every occurrence. */
export function removeBlock(setBlocks: (f: (b: Block[]) => Block[]) => void, b: Block, date: string) {
  if (!b.date) {
    const only = confirm(`“${b.title}” repeats (${repeatLabel(b)}).\n\nOK = skip it on ${prettyDate(date)} only.\nCancel = then choose whether to delete every one.`);
    if (only) return setBlocks((all) => all.map((x) => (x.id === b.id ? { ...x, skip: [...(x.skip ?? []), date] } : x)));
    if (!confirm(`Delete “${b.title}” from every day it repeats on?`)) return;
  }
  setBlocks((all) => all.filter((x) => x.id !== b.id));
}

/** Order of the Day: any single date, with its day and date shown. */
export function Schedule() {
  const [blocks, setBlocks] = useLocalStorage<Block[]>("schedule", SCHEDULE_SEED);
  const [done, setDone] = useLocalStorage<Record<string, string[]>>("block-done", {});
  const [adding, setAdding] = useState(false);
  const now = useNow(30_000);
  const today = now ? dayKey(now) : "";
  const [date, setDate] = useState("");
  useEffect(() => {
    let k = "";
    try {
      k = sessionStorage.getItem(PICK) || "";
    } catch {}
    setDate(k || dayKey());
  }, []);
  const shown = date || today;
  const isToday = shown === today;
  const nowMin = now ? now.getHours() * 60 + now.getMinutes() : -1;
  const list = shown ? blocksOn(blocks, shown) : [];
  const doneIds = done[shown] ?? [];
  const go = (n: number) => shown && setDate(addDays(shown, n));

  const toggle = (id: string) =>
    setDone((all) => {
      const cur = all[shown] ?? [];
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      return { ...all, [shown]: next };
    });

  return (
    <Panel
      title="Order of the Day"
      eyebrow={shown ? `${DAY_LONG[weekdayOf(shown)]} · ${prettyDate(shown, { day: "numeric", month: "long", year: "numeric" })}` : " "}
      icon={CalendarClock}
      className="h-full"
      action={
        <button className="btn-ghost" onClick={() => setAdding((a) => !a)}>
          <Plus size={15} /> Block
        </button>
      }
    >
      <div className="mb-4 flex items-center gap-2">
        <button className="icon-btn" aria-label="Previous day" onClick={() => go(-1)}>
          <ChevronLeft size={16} />
        </button>
        <input type="date" className="input w-auto py-1.5" aria-label="Pick a date" value={shown} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button className="icon-btn" aria-label="Next day" onClick={() => go(1)}>
          <ChevronRight size={16} />
        </button>
        {!isToday && (
          <button className="btn-ghost text-xs" onClick={() => setDate(today)}>
            Today
          </button>
        )}
        <span className="ml-auto text-xs tabular text-parchment-muted">
          {doneIds.filter((id) => list.some((b) => b.id === id)).length}/{list.length} done
        </span>
      </div>

      <AnimatePresence initial={false}>
        {adding && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <BlockForm date={shown} onAdd={(b) => setBlocks((all) => [...all, b])} onClose={() => setAdding(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {list.length === 0 ? (
        <Empty>An unwritten day. Add your first block.</Empty>
      ) : (
        <ol className="relative space-y-2 before:absolute before:bottom-2 before:left-[68px] before:top-2 before:w-px before:bg-gold/10">
          <AnimatePresence initial={false}>
            {list.map((b) => {
              const s = toMinutes(b.start);
              const e = toMinutes(b.end);
              const live = isToday && nowMin >= s && nowMin < e;
              const ticked = doneIds.includes(b.id);
              const past = ticked || (isToday ? nowMin >= e : shown < today);
              const progress = live ? (nowMin - s) / (e - s) : 0;
              return (
                <motion.li key={b.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="group relative grid grid-cols-[60px_1fr] items-stretch gap-4">
                  <div className="pt-2 text-right text-[11px] tabular text-parchment-muted">{formatTime12(b.start)}</div>
                  <span className={cn("absolute left-[64px] top-3 h-2 w-2 rounded-full ring-4 ring-obsidian", CATEGORY[b.category].dot, live && "animate-pulse")} />
                  <div className={cn("relative ml-3 overflow-hidden rounded-lg border border-l-2 border-parchment/[0.08] px-3 py-2 transition", CATEGORY[b.category].bar, live ? "border-gold/30 bg-racing-700/25 shadow-glow" : "bg-parchment/[0.05]", past && "opacity-60")}>
                    {live && <motion.div className="absolute inset-y-0 left-0 bg-gold/[0.06]" initial={false} animate={{ width: `${progress * 100}%` }} />}
                    <div className="relative flex items-center gap-2">
                      <button
                        onClick={() => toggle(b.id)}
                        aria-label={ticked ? `Mark “${b.title}” not done` : `Mark “${b.title}” done`}
                        aria-pressed={ticked}
                        className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded border transition", ticked ? "border-racing-500 bg-racing-700 text-parchment" : "border-gold/30 hover:border-gold")}
                      >
                        {ticked && <Check size={12} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className={cn("truncate text-sm", ticked && "line-through decoration-gold/30")}>{b.title}</p>
                        <p className="text-[11px] tabular text-parchment-muted">
                          {formatTime12(b.start)} – {formatTime12(b.end)} · {CATEGORY[b.category].label}
                          {b.place ? ` · ${b.place}` : ""} · {repeatLabel(b)}
                          {live && <span className="ml-2 text-gold">● now</span>}
                        </p>
                      </div>
                      <button className="icon-btn opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label="Delete block" onClick={() => removeBlock(setBlocks, b, shown)}>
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
