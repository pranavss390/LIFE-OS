"use client";

import { Check, Scale, X } from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { CATEGORY, type Category } from "@/lib/plan";
import { fmtMins, isDone, sumMins, useRecord, type Entry } from "@/lib/record";
import { cn, dayKey, formatTime12 } from "@/lib/utils";

/** Done against planned, one bar per kind. Bars share a scale: the outline is the plan, the fill is what got done. */
export function BalanceBars({ entries }: { entries: Entry[] }) {
  const rows = (Object.keys(CATEGORY) as Category[])
    .map((c) => {
      const es = entries.filter((e) => e.block.category === c);
      return { c, planned: sumMins(es), done: sumMins(es.filter(isDone)) };
    })
    .filter((r) => r.planned > 0);
  const max = Math.max(1, ...rows.map((r) => r.planned));
  return (
    <ul className="space-y-3.5">
      {rows.map(({ c, planned, done }) => (
        <li key={c}>
          <div className="mb-1 flex justify-between text-[16px]">
            <span className="flex items-center gap-2">
              <span className={cn("h-2.5 w-2.5 rounded-full", CATEGORY[c].dot)} />
              {CATEGORY[c].label}
            </span>
            <span className="tabular">
              <b>{fmtMins(done)}</b> <span className="text-parchment-muted">of {fmtMins(planned)}</span>
            </span>
          </div>
          <div className="h-3 min-w-[6px] border border-parchment/50" style={{ width: `${(planned / max) * 100}%` }} aria-hidden>
            <div className={cn("h-full transition-[width] duration-300 ease-out", CATEGORY[c].dot)} style={{ width: `${(done / planned) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Beside the day: what got done of what was planned, blocks still to answer for, and priorities ticked off. */
export function Balance({ date }: { date: string }) {
  const now = useNow(30_000);
  const today = now ? dayKey(now) : "";
  const { dayRecord, mark, ticked } = useRecord();
  const [pomo] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  if (!now || !date) return <Panel title="Balance" eyebrow=" " icon={Scale} tone="green" delay={0.1}>{null}</Panel>;
  const rec = dayRecord(date, today, now.getHours() * 60 + now.getMinutes());
  const unanswered = rec.entries.filter((e) => e.over && e.state === "open");
  const also = ticked(date);
  const focus = pomo[date] ?? 0;
  const answer = "flex min-h-[40px] items-center gap-1 px-1.5 font-sans text-[14px] font-semibold transition-colors";

  return (
    <Panel title="Balance" eyebrow={rec.planned ? `${fmtMins(rec.done)} done of ${fmtMins(rec.planned)} planned` : "Nothing planned"} icon={Scale} tone="green" delay={0.1}>
      {rec.planned > 0 ? <BalanceBars entries={rec.entries} /> : <p className="text-parchment-muted">Add a block and tick it off when it&apos;s done. The time shows here.</p>}

      {unanswered.length > 0 && (
        <section className="mt-7">
          <h3 className="mb-1 text-[19px]">Did {unanswered.length === 1 ? "this" : "these"} happen?</h3>
          <ul>
            {unanswered.map((e) => (
              <li key={e.block.id} className="flex items-center justify-between gap-3 border-b border-parchment/25 py-2">
                <div className="min-w-0">
                  <p className="truncate">{e.block.title}</p>
                  <p className="text-[13px] tabular text-parchment-muted">
                    {formatTime12(e.block.start)} – {formatTime12(e.block.end)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button className={cn(answer, "text-racing-500 hover:text-parchment")} aria-label={`${e.block.title}: done`} onClick={() => mark(date, e.block, "done")}>
                    <Check size={15} /> Done
                  </button>
                  <button className={cn(answer, "text-parchment-dim hover:text-gold")} aria-label={`${e.block.title}: missed`} onClick={() => mark(date, e.block, "missed")}>
                    <X size={15} /> Missed
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(also.length > 0 || focus > 0) && (
        <section className="mt-7">
          <h3 className="mb-1 text-[19px]">Also done</h3>
          <ul>
            {also.map((d) => (
              <li key={d.id} className="flex items-center gap-2 border-b border-parchment/25 py-2">
                <Check size={14} className="shrink-0 text-racing-500" />
                <span className="min-w-0 flex-1 truncate">{d.title}</span>
                {d.kind === "task" && <span className="text-[13px] text-parchment-muted">Priorities</span>}
              </li>
            ))}
            {focus > 0 && (
              <li className="flex items-center gap-2 border-b border-parchment/25 py-2">
                <Check size={14} className="shrink-0 text-racing-500" />
                {focus} focus {focus === 1 ? "session" : "sessions"}
              </li>
            )}
          </ul>
        </section>
      )}
    </Panel>
  );
}
