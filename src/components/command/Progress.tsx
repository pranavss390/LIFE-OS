"use client";

import { motion } from "framer-motion";
import { Award, BookOpen, Brain, CheckCircle2, ChevronLeft, ChevronRight, Dumbbell, ListChecks, PenLine, Plus, Sprout, Timer, Trophy, Users } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Empty } from "@/components/ui/Empty";
import { useNow } from "@/hooks/useNow";
import { addDone } from "@/lib/done";
import { addDays, CATEGORY, DAY_LONG, DAY_SHORT, prettyDate, weekdayOf, weekKeys, weekStart, type Category } from "@/lib/plan";
import { emptyMins, fmtMins, useActivity, type Item, type ItemKind } from "@/lib/progress";
import { cn, dayKey } from "@/lib/utils";

const ICON: Record<ItemKind, typeof Timer> = { task: ListChecks, focus: Timer, habit: Sprout, workout: Dumbbell, mind: Brain, block: CheckCircle2, journal: BookOpen, manual: PenLine, together: Users };

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-parchment/[0.08] bg-obsidian-950/30 p-3">
      <p className="text-[11px] text-parchment-muted">{label}</p>
      <p className="font-display text-2xl tabular text-gold-light">{value}</p>
      {sub && <p className="text-[11px] text-parchment-muted">{sub}</p>}
    </div>
  );
}

function CatBar({ mins }: { mins: Record<Category, number> }) {
  const total = Object.values(mins).reduce((a, b) => a + b, 0);
  const cats = Object.keys(CATEGORY) as Category[];
  return (
    <>
      <div className="flex h-3 overflow-hidden rounded-full bg-obsidian-950/60">
        {total > 0 &&
          cats.map((c) => (
            <motion.div key={c} className={CATEGORY[c].dot} initial={{ width: 0 }} animate={{ width: `${(mins[c] / total) * 100}%` }} transition={{ duration: 0.6 }} />
          ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-parchment-dim">
        {cats.map((c) => (
          <span key={c} className="flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", CATEGORY[c].dot)} />
            {CATEGORY[c].label} {fmtMins(mins[c])}
          </span>
        ))}
      </div>
    </>
  );
}

function DoneList({ items }: { items: Item[] }) {
  if (!items.length) return <Empty>Nothing logged yet. Tick off a task, finish a focus session, or log what you did.</Empty>;
  const sorted = [...items].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  return (
    <ul className="space-y-1.5">
      {sorted.map((i) => {
        const Icon = ICON[i.kind];
        return (
          <li key={i.id} className="flex items-center gap-3 rounded-lg border border-parchment/[0.08] bg-white/[0.02] px-3 py-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-parchment/[0.14] bg-gold/[0.06] text-gold">
              <Icon size={14} strokeWidth={1.6} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">{i.title}</p>
              {(i.detail || i.mins) && (
                <p className="text-[11px] text-parchment-muted">
                  {[i.detail, i.mins && !i.detail?.includes("min") ? fmtMins(i.mins) : ""].filter(Boolean).join(" · ")}
                  {i.at ? ` · ${new Date(i.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : ""}
                </p>
              )}
            </div>
            {i.cat && <span className={cn("h-2 w-2 shrink-0 rounded-full", CATEGORY[i.cat].dot)} title={CATEGORY[i.cat].label} />}
          </li>
        );
      })}
    </ul>
  );
}

function LogForm({ day }: { day: string }) {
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
  };
  return (
    <form onSubmit={submit} className="grid grid-cols-[1fr_72px] gap-2 sm:grid-cols-[1fr_80px_110px_auto]">
      <input className="input col-span-2 sm:col-span-1" aria-label="What did you do?" placeholder="Log something you did…" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input type="number" min={0} className="input" aria-label="Minutes" placeholder="min" value={mins} onChange={(e) => setMins(e.target.value)} />
      <select className="input" aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value as Category)}>
        {(Object.keys(CATEGORY) as Category[]).map((c) => (
          <option key={c} value={c}>
            {CATEGORY[c].label}
          </option>
        ))}
      </select>
      <button className="btn-gold" type="submit">
        <Plus size={14} /> Log
      </button>
    </form>
  );
}

function DayView({ stats, day }: { stats: ReturnType<ReturnType<typeof useActivity>>; day: string }) {
  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Time logged" value={fmtMins(stats.totalMins)} sub={`${stats.items.length} thing${stats.items.length === 1 ? "" : "s"} done`} />
        <Tile label="Deep work" value={fmtMins(stats.focusMins)} sub={`${stats.focusSessions} session${stats.focusSessions === 1 ? "" : "s"}`} />
        <Tile label="Tasks done" value={String(stats.tasks)} sub={`${stats.habits} discipline${stats.habits === 1 ? "" : "s"} kept`} />
        <Tile label="Planned blocks" value={`${stats.blocksDone}/${stats.blocksPlanned}`} sub="ticked off" />
      </div>
      <ProgressBar value={stats.blocksPlanned ? stats.blocksDone / stats.blocksPlanned : 0} tone="green" className="mb-5" />
      <p className="eyebrow mb-2">Where the time went</p>
      <CatBar mins={stats.mins} />
      <p className="eyebrow mb-2 mt-6">What got done</p>
      <DoneList items={stats.items} />
      <p className="eyebrow mb-2 mt-6">Add to the record</p>
      <LogForm day={day} />
    </>
  );
}

function WeekView({ keys, stat }: { keys: string[]; stat: ReturnType<typeof useActivity> }) {
  const days = keys.map(stat);
  const prev = weekKeys(addDays(keys[0], -7)).map(stat);
  const sum = (a: typeof days, f: (d: (typeof days)[number]) => number) => a.reduce((s, d) => s + f(d), 0);
  const mins = emptyMins();
  days.forEach((d) => (Object.keys(mins) as Category[]).forEach((c) => (mins[c] += d.mins[c])));
  const total = sum(days, (d) => d.totalMins);
  const prevTotal = sum(prev, (d) => d.totalMins);
  const max = Math.max(60, ...days.map((d) => d.totalMins));
  const planned = sum(days, (d) => d.blocksPlanned);
  const planDone = sum(days, (d) => d.blocksDone);
  const activeDays = days.filter((d) => d.active).length;
  const best = days.reduce((b, d) => (d.totalMins > b.totalMins ? d : b), days[0]);
  const delta = total - prevTotal;
  const cats = Object.keys(CATEGORY) as Category[];
  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Time logged" value={fmtMins(total)} sub={prevTotal || total ? `${delta >= 0 ? "+" : "−"}${fmtMins(Math.abs(delta))} vs last week` : undefined} />
        <Tile label="Deep work" value={fmtMins(sum(days, (d) => d.focusMins))} sub={`${sum(days, (d) => d.focusSessions)} sessions`} />
        <Tile label="Tasks done" value={String(sum(days, (d) => d.tasks))} sub={`${sum(days, (d) => d.habits)} disciplines kept`} />
        <Tile label="Active days" value={`${activeDays}/7`} sub={planned ? `${planDone}/${planned} blocks ticked` : undefined} />
      </div>

      <p className="eyebrow mb-2">Hours by day</p>
      <div className="mb-1 flex h-44 items-end gap-2" role="img" aria-label="Time logged each day of the week, by category">
        {days.map((d) => (
          <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[10px] tabular text-parchment-muted">{d.totalMins ? fmtMins(d.totalMins) : ""}</span>
            <div className="flex w-full max-w-[44px] flex-col-reverse overflow-hidden rounded-t-md" style={{ height: d.totalMins ? Math.max(4, Math.round((d.totalMins / max) * 130)) : 0 }}>
              {cats.map((c) => (
                <div key={c} className={CATEGORY[c].dot} style={{ height: d.totalMins ? `${(d.mins[c] / d.totalMins) * 100}%` : 0 }} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mb-5 flex gap-2">
        {days.map((d) => (
          <div key={d.day} className="flex-1 text-center">
            <p className={cn("text-[11px]", d.day === dayKey() ? "text-gold" : "text-parchment-muted")}>{DAY_SHORT[weekdayOf(d.day)]}</p>
            <p className="text-[10px] text-parchment-muted/70">{prettyDate(d.day, { day: "numeric" })}</p>
          </div>
        ))}
      </div>

      <p className="eyebrow mb-2">Where the week went</p>
      <CatBar mins={mins} />
      {best.totalMins > 0 && (
        <p className="mt-4 flex items-center gap-2 text-sm text-parchment-dim">
          <Trophy size={15} className="text-gold" /> Strongest day: {DAY_LONG[weekdayOf(best.day)]}, {fmtMins(best.totalMins)}.
        </p>
      )}

      <p className="eyebrow mb-2 mt-6">What got done, day by day</p>
      <div className="space-y-3">
        {days.filter((d) => d.items.length).length === 0 && <Empty>Nothing logged this week yet.</Empty>}
        {days
          .filter((d) => d.items.length)
          .map((d) => (
            <details key={d.day} className="rounded-xl border border-parchment/[0.08] bg-obsidian-950/30 p-3" open={d.day === dayKey()}>
              <summary className="flex cursor-pointer items-center justify-between text-sm">
                <span>
                  {DAY_LONG[weekdayOf(d.day)]} <span className="text-parchment-muted">{prettyDate(d.day)}</span>
                </span>
                <span className="text-xs tabular text-parchment-muted">
                  {d.items.length} done · {fmtMins(d.totalMins)}
                </span>
              </summary>
              <div className="mt-3">
                <DoneList items={d.items} />
              </div>
            </details>
          ))}
      </div>
    </>
  );
}

/** What you actually did: a daily dashboard and a weekly overview. */
export function Progress() {
  const now = useNow(60_000);
  const today = now ? dayKey(now) : "";
  const [view, setView] = useState<"day" | "week">("day");
  const [anchor, setAnchor] = useState("");
  const base = anchor || today;
  const stat = useActivity();
  if (!base) return <div className="min-h-[40vh]" />;
  const keys = weekKeys(base);
  const isToday = base === today;
  const step = view === "day" ? 1 : 7;

  return (
    <Panel
      title="Record of Deeds"
      eyebrow={view === "day" ? `${DAY_LONG[weekdayOf(base)]} · ${prettyDate(base, { day: "numeric", month: "long", year: "numeric" })}` : `Week of ${prettyDate(weekStart(base), { day: "numeric", month: "short" })} – ${prettyDate(keys[6], { day: "numeric", month: "short", year: "numeric" })}`}
      icon={Award}
      action={<Segmented value={view} onChange={setView} options={[{ value: "day", label: "Daily" }, { value: "week", label: "Weekly" }]} />}
    >
      <div className="mb-5 flex items-center gap-2">
        <button className="icon-btn" aria-label={view === "day" ? "Previous day" : "Previous week"} onClick={() => setAnchor(addDays(base, -step))}>
          <ChevronLeft size={16} />
        </button>
        <button className="icon-btn" aria-label={view === "day" ? "Next day" : "Next week"} onClick={() => setAnchor(addDays(base, step))}>
          <ChevronRight size={16} />
        </button>
        {(view === "day" ? !isToday : weekStart(base) !== weekStart(today)) && (
          <button className="btn-ghost text-xs" onClick={() => setAnchor("")}>
            {view === "day" ? "Today" : "This week"}
          </button>
        )}
      </div>
      {view === "day" ? <DayView stats={stat(base)} day={base} /> : <WeekView keys={keys} stat={stat} />}
    </Panel>
  );
}
