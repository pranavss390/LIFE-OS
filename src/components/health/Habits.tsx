"use client";

import { motion } from "framer-motion";
import { Check, Droplets, Flame, GlassWater, Minus, Plus, Sprout, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { cn, dayKey, lastNDays, uid, weekdayShort } from "@/lib/utils";

export interface Habit {
  id: string;
  name: string;
}

export const HABIT_SEED: Habit[] = [
  { id: "h1", name: "Up before 6:30" },
  { id: "h2", name: "10k steps" },
  { id: "h3", name: "No phone first hour" },
  { id: "h4", name: "Cold shower" },
  { id: "h5", name: "Read 30 pages" },
];

export function Hydration() {
  const [log, setLog] = useLocalStorage<Record<string, number>>("hydration", {});
  const [target] = useLocalStorage<number>("hydration-target", 8);
  const [glass] = useLocalStorage<number>("hydration-glass", 250);
  const [week, setWeek] = useState<string[]>([]);
  useEffect(() => setWeek(lastNDays(7)), []);
  const today = week[week.length - 1] ?? "";
  const glasses = log[today] ?? 0;
  const set = (n: number) => today && setLog((l) => ({ ...l, [today]: Math.max(0, n) }));

  return (
    <Panel title="Hydration" eyebrow={`${glasses * glass} ml of ${target * glass} ml`} icon={Droplets} tone="green" delay={0.05}>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: Math.max(target, glasses) }).map((_, i) => {
          const filled = i < glasses;
          return (
            <motion.button
              key={i}
              whileTap={{ scale: 0.85 }}
              onClick={() => set(filled && i === glasses - 1 ? i : i + 1)}
              aria-label={`Glass ${i + 1}`}
              className={cn(
                "flex h-11 w-9 items-center justify-center rounded-md border transition",
                filled ? "border-gold/50 bg-gold/15 text-gold-light" : "border-parchment/[0.08] text-parchment-muted/50 hover:border-gold/30",
              )}
            >
              <GlassWater size={18} strokeWidth={1.5} />
            </motion.button>
          );
        })}
      </div>
      <div className="mt-4 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <button className="icon-btn" aria-label="Remove glass" onClick={() => set(glasses - 1)}>
            <Minus size={15} />
          </button>
          <span className="font-display text-3xl tabular">
            {glasses}
            <span className="text-base text-parchment-muted">/{target}</span>
          </span>
          <button className="icon-btn" aria-label="Add glass" onClick={() => set(glasses + 1)}>
            <Plus size={15} />
          </button>
        </div>
        <a href="#health-settings" className="font-sans text-[12.5px] font-semibold text-parchment-muted underline-offset-4 hover:text-parchment hover:underline">
          Change target
        </a>
      </div>
      <div className="mt-4 flex h-12 items-end gap-1.5">
        {week.map((d) => {
          const v = log[d] ?? 0;
          return (
            <div key={d} className="flex flex-1 flex-col items-center gap-1">
              <motion.div
                className={cn("w-full rounded-sm", v >= target ? "bg-gold/70" : "bg-racing-500/50")}
                initial={false}
                animate={{ height: `${Math.min(1, v / target) * 32 + 2}px` }}
              />
              <span className="text-[9px] text-parchment-muted">{weekdayShort(d)}</span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

export function Habits() {
  const [habits, setHabits] = useLocalStorage<Habit[]>("habits", HABIT_SEED);
  const [checks, setChecks] = useLocalStorage<Record<string, string[]>>("habit-checks", {});
  const [name, setName] = useState("");
  const [days, setDays] = useState<string[]>([]);
  useEffect(() => setDays(lastNDays(7)), []);
  const today = days[days.length - 1];

  const toggle = (day: string, id: string) =>
    setChecks((c) => {
      const set = new Set(c[day] ?? []);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      return { ...c, [day]: Array.from(set) };
    });

  const streak = (id: string) => {
    let n = 0;
    const d = new Date();
    // Today counts if checked; otherwise streak runs through yesterday
    if (!(checks[dayKey(d)] ?? []).includes(id)) d.setDate(d.getDate() - 1);
    while ((checks[dayKey(d)] ?? []).includes(id)) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  };

  const doneToday = today ? (checks[today] ?? []).filter((id) => habits.some((h) => h.id === id)).length : 0;

  return (
    <Panel
      title="Daily Disciplines"
      eyebrow="Habit tracker"
      icon={Sprout}
      delay={0.1}
      action={
        <span className="text-xs tabular text-parchment-muted">
          {doneToday}/{habits.length} today
        </span>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th />
              {days.map((d) => (
                <th key={d} className={cn("pb-2 text-center text-[10px] font-medium", d === today ? "text-gold" : "text-parchment-muted")}>
                  {weekdayShort(d)}
                </th>
              ))}
              <th className="pb-2 pl-2 text-right text-parchment-muted" title="Current streak">
                <Flame size={12} className="ml-auto text-gold/70" />
              </th>
            </tr>
          </thead>
          <tbody>
            {habits.map((h) => (
              <tr key={h.id} className="group">
                <td className="py-1 pr-1 sm:pr-3">
                  <div className="flex items-center gap-1">
                    <span className="leading-snug">{h.name}</span>
                    <button
                      className="icon-btn h-6 w-5 shrink-0 transition sm:w-6 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                      aria-label="Delete habit"
                      onClick={() => setHabits((all) => all.filter((x) => x.id !== h.id))}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </td>
                {days.map((d) => {
                  const on = (checks[d] ?? []).includes(h.id);
                  return (
                    <td key={d} className="px-px py-1 text-center">
                      <motion.button
                        whileTap={{ scale: 0.8 }}
                        onClick={() => toggle(d, h.id)}
                        aria-label={`${h.name} on ${d}`}
                        className={cn(
                          "inline-flex h-7 w-6 items-center sm:w-7 justify-center rounded-md border transition",
                          on
                            ? "border-racing-500 bg-racing-700/70 text-gold-light"
                            : d === today
                              ? "border-gold/40 hover:bg-gold/10"
                              : "border-parchment/[0.08] hover:border-gold/30",
                        )}
                      >
                        {on && <Check size={13} strokeWidth={2.5} />}
                      </motion.button>
                    </td>
                  );
                })}
                <td className="py-1 text-right font-display tabular text-gold-light">{streak(h.id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setHabits((all) => [...all, { id: uid(), name: name.trim() }]);
          setName("");
        }}
      >
        <input className="input" placeholder="New discipline" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-gold shrink-0" type="submit">
          <Plus size={14} /> Add
        </button>
      </form>
    </Panel>
  );
}
