"use client";

import { useState } from "react";
import { Award } from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { useNow } from "@/hooks/useNow";
import { addDays, DAY_LONG, DAY_SHORT, prettyDate, weekdayOf, type Block } from "@/lib/plan";
import { fmtMins, insights, movedTo, reviseBlock, useExtras, useRecord } from "@/lib/record";
import { cn, dayKey, formatTime12, toMinutes } from "@/lib/utils";
import { toHHMM } from "@/lib/quickBlock";
import { WeekLog } from "./AlsoDone";
import { BalanceBars } from "./Balance";

/** How the week's time went: ticked blocks against the plan, and what stands out. */
export function WeekReview({ keys, onOpenDay }: { keys: string[]; onOpenDay: (key: string) => void }) {
  const now = useNow(60_000);
  const today = now ? dayKey(now) : "";
  const { blocks, setBlocks, dayRecord, doneIds } = useRecord();
  const extrasOn = useExtras();
  // the schedule as it was before a suggested move, for Undo
  const [moved, setMoved] = useState<{ before: Block[]; after: Block[]; text: string } | null>(null);
  if (!now || !keys.length || keys[0] > today) return null;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const read = (k: string) => dayRecord(k, today, nowMin);
  const week = keys.map(read);
  const total = (days: typeof week, f: "done" | "planned") => days.reduce((s, d) => s + d[f], 0);
  const done = total(week, "done");
  const planned = total(week, "planned");
  const current = keys.includes(today);
  // compare like with like: this week so far against the same days last week
  const before = total((current ? keys.filter((k) => k <= today) : keys).map((k) => read(addDays(k, -7))), "done");
  const delta = done - before;
  const max = Math.max(60, ...week.map((d) => d.planned));
  const notes = insights(week, blocks, today);
  const title = current ? "How your week is going" : "How your week went";
  const eyebrow = `${prettyDate(keys[0])} – ${prettyDate(keys[6])}`;

  if (!done)
    return (
      <Panel title={title} eyebrow={eyebrow} icon={Award}>
        <p className="text-parchment-dim">{current ? "No blocks ticked yet this week. Tick blocks off as you finish them, and your hours show here." : "No blocks were ticked off this week."}</p>
        <WeekLog days={week} extrasOn={extrasOn} />
      </Panel>
    );

  return (
    <Panel title={title} eyebrow={eyebrow} icon={Award}>
      <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="font-display text-[44px] font-extrabold leading-none tracking-[-0.03em] sm:text-[52px]">{fmtMins(done)}</p>
          <p className="mt-1 text-[17px] text-parchment-dim">
            done of {fmtMins(planned)} planned
            {before > 0 && (delta ? `, ${fmtMins(Math.abs(delta))} ${delta > 0 ? "more" : "less"} than ${current ? "by this day last week" : "the week before"}` : `, the same as ${current ? "by this day last week" : "the week before"}`)}
          </p>
          <div className="mt-6 flex">
            {week.map((d) => (
              <button
                key={d.day}
                type="button"
                onClick={() => onOpenDay(d.day)}
                aria-label={`${DAY_LONG[weekdayOf(d.day)]}: ${fmtMins(d.done)} done of ${fmtMins(d.planned)} planned. Open the day.`}
                title={`${fmtMins(d.done)} done of ${fmtMins(d.planned)}`}
                className="group flex min-w-0 flex-1 flex-col items-center"
              >
                <span className="flex h-44 w-full flex-col items-center justify-end">
                  <span className="mb-1 whitespace-nowrap text-[12px] tabular sm:text-[13px]">{d.done ? fmtMins(d.done) : ""}</span>
                  {d.planned > 0 && (
                    <span className="flex w-[62%] max-w-[46px] items-end border border-b-0 border-parchment/50 group-hover:border-gold" style={{ height: Math.max(4, (d.planned / max) * 145) }}>
                      <span className="w-full bg-parchment transition-[height] duration-300 ease-out group-hover:bg-gold" style={{ height: `${(d.done / d.planned) * 100}%` }} />
                    </span>
                  )}
                </span>
                <span className={cn("w-full border-t border-parchment pt-1 text-center font-sans text-[13px] group-hover:text-gold", d.day === today && "font-bold text-gold")}>{DAY_SHORT[weekdayOf(d.day)]}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 font-sans text-[12.5px] text-parchment-muted">Filled is done, outline is planned.</p>
        </div>
        <div>
          <h3 className="mb-3 text-[19px]">Where it went</h3>
          <BalanceBars entries={week.flatMap((d) => d.entries)} />
        </div>
      </div>

      {(notes.length > 0 || moved) && (
        <section className="mt-9">
          <h3 className="mb-1 text-[19px]">What stands out</h3>
          <ul className="border-b border-parchment/25">
            {notes.map((n) => {
              const b = n.move && blocks.find((x) => x.id === n.move!.id);
              return (
                <li key={n.key} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-parchment/25 py-2.5 text-[17px]">
                  <b>{n.lead}</b>
                  <span className="text-parchment-dim">{n.detail}</span>
                  {n.move && b && !moved && (
                    <button
                      type="button"
                      className="min-h-[36px] border-b-2 border-gold font-sans text-[14px] font-semibold hover:text-gold sm:ml-auto"
                      onClick={() => {
                        // too late for today: ticked already, or either time has gone by
                        const settled = doneIds(today).includes(b.id) || Math.min(n.move!.start, toMinutes(b.start)) <= nowMin;
                        const after = reviseBlock(blocks, movedTo(b, n.move!.start), today, settled);
                        setMoved({ before: blocks, after, text: `${b.title} is at ${formatTime12(toHHMM(n.move!.start))} from ${settled ? "tomorrow" : "today"}.` });
                        setBlocks(after);
                      }}
                    >
                      Move it to {formatTime12(toHHMM(n.move.start)).replace(":00", "")}
                    </button>
                  )}
                </li>
              );
            })}
            {moved && (
              <li role="status" className="flex flex-wrap items-baseline gap-x-3 border-t border-parchment/25 py-2.5 text-[17px]">
                {moved.text}
                {JSON.stringify(blocks) === JSON.stringify(moved.after) && (
                  <button
                    type="button"
                    className="min-h-[36px] border-b-2 border-gold font-sans text-[14px] font-semibold hover:text-gold"
                    onClick={() => {
                      setBlocks(moved.before);
                      setMoved(null);
                    }}
                  >
                    Undo
                  </button>
                )}
              </li>
            )}
          </ul>
        </section>
      )}
      <WeekLog days={week} extrasOn={extrasOn} />
    </Panel>
  );
}
