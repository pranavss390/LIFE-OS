"use client";

import { CalendarRange, ChevronLeft, ChevronRight, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { TimetableDialog } from "@/components/ai/TimetableDialog";
import { addDays, blockMins, blocksOn, CATEGORY, DAY_SHORT, prettyDate, repeatLabel, weekKeys, weekStart, type Block } from "@/lib/plan";
import { cn, dayKey, formatTime12 } from "@/lib/utils";
import { BlockComposer } from "./BlockComposer";
import { fmtMins, useRecord } from "@/lib/record";
import { WeekReview } from "./WeekReview";
import { removeBlock } from "./Schedule";
import { useNow } from "@/hooks/useNow";

/** The week at a glance: seven dated columns. Classes repeat weekly; one-off blocks sit on their date. */
export function Week({ onOpenDay }: { onOpenDay: (key: string) => void }) {
  const [blocks, setBlocks] = useLocalStorage<Block[]>("schedule", []);
  const { doneIds } = useRecord();
  const now = useNow(60_000);
  const today = now ? dayKey(now) : "";
  const [anchor, setAnchor] = useState("");
  const base = anchor || today;
  const [adding, setAdding] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [routine, setRoutine] = useState(false);
  const keys = base ? weekKeys(base) : [];
  // the every-day routine is shown on the Today page; here it's optional so the week reads as a timetable
  const shown = routine ? blocks : blocks.filter((b) => b.date || b.days?.length);
  const routineCount = blocks.filter((b) => !b.date && !b.days?.length && !b.until).length;
  const start = base ? weekStart(base) : "";

  const total = keys.reduce((s, k) => s + blocksOn(shown, k).reduce((a, b) => a + blockMins(b), 0), 0);
  const hasImported = blocks.some((b) => b.src === "timetable");

  const applyImport = (list: Block[], replace: boolean) => {
    setBlocks((all) => [...(replace ? all.filter((b) => b.src !== "timetable") : all), ...list]);
    setImporting(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2">
        <button className="icon-btn" aria-label="Previous week" onClick={() => setAnchor(addDays(start, -7))}>
          <ChevronLeft size={16} />
        </button>
        <span className="min-w-[150px] text-center text-[17px] tabular">{keys.length ? `${prettyDate(keys[0])} – ${prettyDate(keys[6])}` : " "}</span>
        <button className="icon-btn" aria-label="Next week" onClick={() => setAnchor(addDays(start, 7))}>
          <ChevronRight size={16} />
        </button>
        {start !== weekStart(today || base) && (
          <button className="font-sans btn-ghost text-xs" onClick={() => setAnchor("")}>
            This week
          </button>
        )}
      </div>
      <WeekReview key={start} keys={keys} onOpenDay={onOpenDay} />
      <Panel
        title="The Week"
        eyebrow={`${fmtMins(total)} planned${routine || !routineCount ? "" : ", without the daily routine"}`}
        icon={CalendarRange}
        action={
          <div className="flex items-center gap-1.5">
            <button className="btn-ghost" onClick={() => setImporting(true)}>
              <Sparkles size={14} /> Import timetable
            </button>
            <button className="btn-ghost" onClick={() => setAdding(adding ? null : base)}>
              <Plus size={15} /> Block
            </button>
          </div>
        }
      >
        <label className="font-sans mb-4 flex items-center justify-end gap-2 text-xs text-parchment-dim">
          <input type="checkbox" checked={routine} onChange={(e) => setRoutine(e.target.checked)} />
          Include daily routine ({routineCount})
        </label>

        {adding && (
          <BlockComposer
            key={adding}
            blocks={blocks}
            date={adding}
            onSave={(b, on) => {
              setBlocks((all) => [...all, b]);
              setAnchor(on);
            }}
            onClose={() => setAdding(null)}
          />
        )}

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
          {keys.map((k) => {
            const list = blocksOn(shown, k);
            const isToday = k === today;
            const dn = doneIds(k);
            const [wd] = [new Date(k + "T12:00:00").getDay()];
            return (
              <section key={k} aria-label={`${DAY_SHORT[wd]} ${prettyDate(k)}`} className={cn("rounded-xl border p-2.5", isToday ? "border-gold/40 bg-racing-700/15" : "border-parchment/[0.08] bg-obsidian-950/30")}>
                <div className="mb-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenDay(k);
                    }}
                    className="group text-left"
                    title="Open this day"
                  >
                    <p className={cn("font-display text-lg leading-none", isToday && "text-gold-light")}>{DAY_SHORT[wd]}</p>
                    <p className="font-sans text-[13px] text-parchment-muted group-hover:text-gold">{prettyDate(k)}</p>
                  </button>
                  <button className="icon-btn h-7 w-7" aria-label={`Add a block on ${DAY_SHORT[wd]} ${prettyDate(k)}`} onClick={() => setAdding(k)}>
                    <Plus size={13} />
                  </button>
                </div>
                {list.length === 0 ? (
                  <p className="py-3 text-center font-serif text-xs text-parchment-muted">Free day</p>
                ) : (
                  <ul className="space-y-1.5">
                    {list.map((b) => (
                      <li key={b.id} className={cn("group rounded-lg border border-l-2 border-parchment/20 bg-parchment/[0.05] px-2 py-1.5", CATEGORY[b.category].bar, dn.includes(b.id) && "opacity-50")}>
                        <div className="flex items-start justify-between gap-1">
                          <p className={cn("font-sans text-[13px] leading-snug", dn.includes(b.id) && "line-through decoration-gold/30")}>{b.title}</p>
                          <button className="icon-btn -mr-1 -mt-0.5 h-6 w-6 shrink-0 transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0 focus:opacity-100" aria-label={`Delete ${b.title}`} onClick={() => void removeBlock(b, k)}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                        <p className="font-sans text-[13px] tabular text-parchment-muted">
                          {formatTime12(b.start)} – {formatTime12(b.end)}
                          {b.place ? ` · ${b.place}` : ""}
                        </p>
                        <p className="font-sans text-[13px] text-parchment-muted/80">{repeatLabel(b)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>

        {importing && <TimetableDialog hasImported={hasImported} onApply={applyImport} onClose={() => setImporting(false)} />}
      </Panel>
    </div>
  );
}
