"use client";

import { BookOpen, Brain, Check, Dumbbell, PenLine, Plus, Sprout, Timer, Users, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { addDone } from "@/lib/done";
import { CATEGORY, DAY_LONG, prettyDate, weekdayOf, type Category } from "@/lib/plan";
import { fmtMins, isDone, type DayRecord, type Extra, type ExtraKind } from "@/lib/record";
import { cn, dayKey, formatTime12 } from "@/lib/utils";

const ICON: Record<ExtraKind, LucideIcon> = { task: Check, focus: Timer, habit: Sprout, workout: Dumbbell, mind: Brain, journal: BookOpen, manual: PenLine, together: Users };

function Item({ icon: Icon, title, detail, cat }: { icon: LucideIcon; title: string; detail?: string; cat?: Category }) {
  return (
    <li className="flex items-center gap-3 py-1.5 text-[18px]">
      <Icon size={14} className="shrink-0 text-racing-500" />
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {detail && <span className="font-sans shrink-0 text-[13px] tabular text-parchment-muted">{detail}</span>}
      {cat && <span className={cn("h-2.5 w-2.5 shrink-0", CATEGORY[cat].dot)} title={CATEGORY[cat].label} />}
    </li>
  );
}

export const ExtraItems = ({ extras }: { extras: Extra[] }) => extras.map((x) => <Item key={x.id} icon={ICON[x.kind]} title={x.title} detail={x.detail} cat={x.cat} />);

/** Note something done that wasn't on the schedule. */
export function LogForm({ day }: { day: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [mins, setMins] = useState("");
  const [cat, setCat] = useState<Category>("study");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const m = Math.max(0, Math.min(1440, Math.round(Number(mins) || 0)));
    const now = new Date();
    // logging for another day: stamp it at noon of that day
    const at = day === dayKey(now) ? now.getTime() : new Date(day + "T12:00:00").getTime();
    addDone({ kind: "manual", title: title.trim(), mins: m || undefined, category: cat, at });
    setTitle("");
    setMins("");
    setOpen(false);
  };
  if (!open)
    return (
      <button type="button" className="mt-2 flex min-h-[40px] items-center gap-1.5 font-sans text-[14px] font-semibold hover:text-gold" onClick={() => setOpen(true)}>
        <Plus size={15} /> Log something else you did
      </button>
    );
  return (
    <form onSubmit={submit} onKeyDown={(e) => e.key === "Escape" && setOpen(false)} className="mt-2 space-y-2">
      <input autoFocus className="input" aria-label="What did you do?" placeholder="What did you do?" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="flex items-end gap-3">
        <input type="number" min={0} className="input w-20" aria-label="Minutes" placeholder="min" value={mins} onChange={(e) => setMins(e.target.value)} />
        <select className="input w-auto flex-1" aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value as Category)}>
          {(Object.keys(CATEGORY) as Category[]).map((c) => (
            <option key={c} value={c}>
              {CATEGORY[c].label}
            </option>
          ))}
        </select>
        <button className="btn-gold shrink-0" type="submit">
          Log
        </button>
      </div>
    </form>
  );
}

/** Everything done that week, day by day: ticked blocks first, then the rest. */
export function WeekLog({ days, extrasOn }: { days: DayRecord[]; extrasOn: (day: string) => Extra[] }) {
  const rows = days.map((d) => ({ d, blocks: d.entries.filter(isDone), extras: extrasOn(d.day) })).filter((r) => r.blocks.length || r.extras.length);
  if (!rows.length) return null;
  const all = rows.flatMap((r) => r.extras);
  const count = (k: ExtraKind) => all.filter((x) => x.kind === k).length;
  const focus = all.filter((x) => x.kind === "focus").reduce((s, x) => s + (x.mins ?? 0), 0);
  const ticked = rows.reduce((s, r) => s + r.blocks.length, 0);
  const planned = days.reduce((s, d) => s + d.entries.length, 0);
  const n = (c: number, one: string, many: string) => `${c} ${c === 1 ? one : many}`;
  const facts = [
    `${ticked}/${planned} blocks ticked`,
    n(count("task"), "task done", "tasks done"),
    `${fmtMins(focus)} of deep work`,
    n(count("habit"), "discipline kept", "disciplines kept"),
    `active on ${n(rows.length, "day", "days")}`,
  ];
  return (
    <section className="mt-14">
      <h3 className="mb-3 font-headline text-[30px] font-normal leading-none">What got done, day by day</h3>
      <p className="mb-2 mt-2 text-[18px] text-parchment-dim">{facts.join(", ")}.</p>
      {rows.map(({ d, blocks, extras }) => (
        <details key={d.day} open={d.day === dayKey()}>
          <summary className="flex min-h-[48px] cursor-pointer text-[19px] items-center justify-between gap-3 hover:text-gold">
            <span>
              <b>{DAY_LONG[weekdayOf(d.day)]}</b> <span className="text-parchment-muted">{prettyDate(d.day)}</span>
            </span>
            <span className="text-[14px] tabular text-parchment-muted">
              {blocks.length + extras.length} done, {fmtMins(d.done)}
            </span>
          </summary>
          <ul className="pb-4">
            {blocks.map((e) => (
              <Item key={e.block.id} icon={Check} title={e.block.title} detail={`${formatTime12(e.block.start)} – ${formatTime12(e.block.end)}`} cat={e.block.category} />
            ))}
            <ExtraItems extras={extras} />
          </ul>
        </details>
      ))}
    </section>
  );
}
