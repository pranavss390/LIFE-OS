"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { choose, dropItem, undoBar } from "@/components/ui/Feedback";
import { get, put } from "@/lib/aiStore";
import { Struck, Tick } from "@/components/ui/Tick";
import { Empty } from "@/components/ui/Empty";
import { useNow } from "@/hooks/useNow";
import { cn, dayKey, formatTime12, toMinutes } from "@/lib/utils";
import { addDays, blocksOn, CATEGORY, DAY_LONG, prettyDate, repeatLabel, weekdayOf, type Block } from "@/lib/plan";
import { reviseBlock, useRecord } from "@/lib/record";
import { BlockComposer } from "./BlockComposer";

/** Remove one block: for a repeating one, either just this date or every occurrence. */
export async function removeBlock(b: Block, date: string) {
  if (b.date) return dropItem("schedule", b.id, b.title);
  const day = prettyDate(date);
  const what = await choose(
    `Delete “${b.title}”?`,
    [
      { label: `Only on ${day}`, value: "one" },
      { label: "Every one", value: "all" },
    ],
    `It repeats: ${repeatLabel(b)}.`,
  );
  if (what === "all") dropItem("schedule", b.id, b.title);
  if (what !== "one") return;
  const skip = (f: (days: string[]) => string[]) => put("schedule", get<Block[]>("schedule", []).map((x) => (x.id === b.id ? { ...x, skip: f(x.skip ?? []) } : x)));
  skip((days) => [...days, date]);
  undoBar(`Deleted “${b.title}” on ${day}`, () => skip((days) => days.filter((d) => d !== date)));
}

/** Order of the Day: any single date, with its day and date shown. */
export function Schedule({ date, setDate }: { date: string; setDate: (key: string) => void }) {
  const { blocks, setBlocks, mark, doneIds: doneOn } = useRecord();
  // the composer: open for a new block, or on the block being changed
  const [composing, setComposing] = useState<"new" | Block | null>(null);
  const now = useNow(30_000);
  const today = now ? dayKey(now) : "";
  const shown = date || today;
  const isToday = shown === today;
  const nowMin = now ? now.getHours() * 60 + now.getMinutes() : -1;
  const list = shown ? blocksOn(blocks, shown) : [];
  const doneIds = doneOn(shown);
  const go = (n: number) => shown && setDate(addDays(shown, n));

  return (
    <Panel
      title="Order of the Day"
      eyebrow={shown ? `${DAY_LONG[weekdayOf(shown)]} · ${prettyDate(shown, { day: "numeric", month: "long", year: "numeric" })}` : " "}
      icon={CalendarClock}
      className="h-full"
      action={
        <button className="btn-ghost" aria-expanded={!!composing} onClick={() => setComposing((c) => (c ? null : "new"))}>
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
          <button className="font-sans btn-ghost text-xs" onClick={() => setDate(today)}>
            Today
          </button>
        )}
        <span className="font-sans ml-auto text-xs tabular text-parchment-muted">
          {doneIds.filter((id) => list.some((b) => b.id === id)).length}/{list.length} done
        </span>
      </div>

      <AnimatePresence initial={false}>
        {composing && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <BlockComposer
              key={composing === "new" ? "new" : composing.id}
              blocks={blocks}
              date={shown}
              edit={composing === "new" ? undefined : composing}
              onSave={(b, on) => {
                setBlocks((all) => reviseBlock(all, b, today, doneOn(today).includes(b.id)));
                setDate(on);
              }}
              onClose={() => setComposing(null)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {list.length === 0 ? (
        <Empty art="day" title="An unwritten day." action={{ label: "Add your first block", onClick: () => setComposing("new") }}>
          Give the hours a shape before they slip away.
        </Empty>
      ) : (
        <ol className="relative before:absolute before:bottom-2 before:left-[68px] before:top-2 before:w-px before:bg-parchment/25">
          <AnimatePresence initial={false}>
            {list.map((b) => {
              const s = toMinutes(b.start);
              const e = toMinutes(b.end);
              const live = isToday && nowMin >= s && nowMin < e;
              const ticked = doneIds.includes(b.id);
              const past = ticked || (isToday ? nowMin >= e : shown < today);
              const progress = live ? (nowMin - s) / (e - s) : 0;
              return (
                <motion.li key={b.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="group relative grid grid-cols-[60px_1fr] items-stretch gap-2 sm:gap-4">
                  <div className="font-sans pt-3 text-right text-[13px] tabular text-parchment-muted">{formatTime12(b.start)}</div>
                  <span className={cn("absolute left-[64px] top-[18px] h-2 w-2 rounded-full ring-4 ring-obsidian", CATEGORY[b.category].dot, live && "animate-pulse")} />
                  <div className={cn("relative ml-3 overflow-hidden border-b border-l-[3px] border-b-parchment/25 px-3 py-3 transition-colors", CATEGORY[b.category].bar, live && "bg-gold/[0.05]")}>
                    {live && <motion.div className="absolute inset-y-0 left-0 bg-gold/[0.06]" initial={false} animate={{ width: `${progress * 100}%` }} />}
                    <div className="relative flex items-center gap-2 max-sm:-mr-2 max-sm:gap-x-1.5 max-sm:[&>.icon-btn]:w-7">
                      <button
                        onClick={() => mark(shown, b, ticked ? "open" : "done")}
                        aria-label={ticked ? `Mark “${b.title}” not done` : `Mark “${b.title}” done`}
                        aria-pressed={ticked}
                        className="relative shrink-0 after:absolute after:-inset-2.5 after:content-['']"
                      >
                        <Tick on={ticked} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className={cn("text-[16px] leading-snug", past && "text-parchment-dim")}>
                          <Struck on={ticked}>{b.title}</Struck>
                        </p>
                        <p className="font-sans text-[13px] tabular text-parchment-muted">
                          {formatTime12(b.start)} – {formatTime12(b.end)} · {CATEGORY[b.category].label}
                          {b.place ? ` · ${b.place}` : ""} · {repeatLabel(b)}
                          {live && <span className="ml-2 text-gold-light">● now</span>}
                        </p>
                      </div>
                      {b.src !== "digicampus" && (
                        <button className="icon-btn transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0" aria-label={`Change “${b.title}”`} onClick={() => setComposing(b)}>
                          <Pencil size={14} />
                        </button>
                      )}
                      <button className="icon-btn transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0" aria-label="Delete block" onClick={() => void removeBlock(b, shown)}>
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
