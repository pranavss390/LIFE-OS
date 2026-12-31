"use client";

import { motion } from "framer-motion";
import { Check, Droplets, Plus, Sprout, Trash2 } from "lucide-react";
import { useState } from "react";
import { dropItem } from "@/components/ui/Feedback";
import { Empty, focusField } from "@/components/ui/Empty";
import { Panel } from "@/components/ui/Panel";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useToday } from "@/hooks/useToday";
import { cn, dayKey, lastNDays, uid, weekdayShort } from "@/lib/utils";

export interface Habit {
  id: string;
  name: string;
}


export function Hydration() {
  const [log, setLog] = useLocalStorage<Record<string, number>>("hydration", {});
  const [target] = useLocalStorage<number>("hydration-target", 8);
  const [glass] = useLocalStorage<number>("hydration-glass", 250);
  const today = useToday();
  const week = today ? lastNDays(7) : [];
  const glasses = log[today] ?? 0;
  const set = (n: number) => today && setLog((l) => ({ ...l, [today]: Math.max(0, n) }));

  return (
    <Panel title="Water" eyebrow={`${glasses * glass} ml of ${target * glass} ml`} icon={Droplets} delay={0.05}>
      <p className="font-headline text-[88px] leading-[0.86]">
        {glasses}
        <span className="ml-2 text-[28px] text-parchment-muted">of {target}</span>
      </p>
      <div className="mt-6 flex gap-1.5">
        {Array.from({ length: Math.max(target, glasses) }).map((_, i) => {
          const filled = i < glasses;
          return (
            <button
              key={i}
              onClick={() => set(filled && i === glasses - 1 ? i : i + 1)}
              aria-label={`Glass ${i + 1}`}
              aria-pressed={filled}
              className={cn("h-16 min-w-0 flex-1 transition-colors", filled ? "bg-parchment" : "bg-obsidian-600 hover:bg-parchment/40")}
            />
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button className="btn-gold" onClick={() => set(glasses + 1)}>
          Add a glass
        </button>
        {glasses > 0 && (
          <button className="link py-2" onClick={() => set(glasses - 1)}>
            Take one off
          </button>
        )}
        <a href="#settings-body" className="link ml-auto py-2">
          Change target
        </a>
      </div>
      {week.some((d) => log[d]) && <div className="mt-10 flex h-28 items-end gap-1.5">
        {week.map((d) => {
          const v = log[d] ?? 0;
          return (
            <div key={d} className="flex flex-1 flex-col items-center gap-1">
              <motion.div
                className={cn("w-full", v >= target ? "bg-parchment" : "bg-racing-500")}
                initial={false}
                animate={{ height: `${Math.min(1, v / target) * 72 + 2}px` }}
              />
              <span className="font-sans text-[13px] text-parchment-muted">{weekdayShort(d)}</span>
            </div>
          );
        })}
      </div>}
    </Panel>
  );
}

export function Habits() {
  const [habits, setHabits] = useLocalStorage<Habit[]>("habits", []);
  const [checks, setChecks] = useLocalStorage<Record<string, string[]>>("habit-checks", {});
  const [name, setName] = useState("");
  const today = useToday();
  const days = today ? lastNDays(7) : [];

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
      title="Disciplines"
      eyebrow="The last seven days"
      icon={Sprout}
      delay={0.1}
      action={
        habits.length > 0 && (
          <span className="font-sans text-[15px] tabular text-parchment-dim">
            {doneToday} of {habits.length} today
          </span>
        )
      }
    >
      {habits.length === 0 ? (
        <Empty art="plant" title="No disciplines yet." action={{ label: "Name your first one", onClick: () => focusField("New discipline") }}>
          One small thing, kept every day.
        </Empty>
      ) : (
      <div className="overflow-x-auto">
        <table className="w-full table-fixed">
          <thead>
            <tr>
              <th className="w-[30%] sm:w-[44%]" />
              {days.map((d) => (
                <th key={d} className={cn("font-sans pb-2 text-center text-[13px] font-medium", d === today ? "text-gold" : "text-parchment-muted")}>
                  {weekdayShort(d)}
                </th>
              ))}
              <th className="w-[52px] pb-2 pl-1 text-right text-parchment-muted" title="Current streak">
                <span className="font-sans text-[13px] font-medium">Streak</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {habits.map((h) => (
              <tr key={h.id} className="group">
                <td className="py-1 pr-2 sm:pr-4">
                  <div className="flex items-center gap-1">
                    <span className="text-[17px] leading-tight sm:text-[20px]">{h.name}</span>
                    <button
                      className="icon-btn h-7 w-7 shrink-0 transition focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                      aria-label={`Delete ${h.name}`}
                      onClick={() => dropItem("habits", h.id, h.name)}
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
                          "inline-flex h-9 w-full max-w-[52px] align-middle [@media(pointer:coarse)]:h-11 items-center justify-center transition-colors",
                          on ? "bg-racing-500 text-obsidian-950" : d === today ? "bg-obsidian-600 hover:bg-parchment/40" : "bg-obsidian-700/70 hover:bg-obsidian-600",
                        )}
                      >
                        {on && <Check size={13} strokeWidth={2.5} />}
                      </motion.button>
                    </td>
                  );
                })}
                <td className="py-1 pl-2 text-right font-headline text-[26px] leading-none tabular">{streak(h.id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
      <form
        className="mt-8 flex items-end gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setHabits((all) => [...all, { id: uid(), name: name.trim() }]);
          setName("");
        }}
      >
        <input className="input" placeholder="New discipline" aria-label="New discipline" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-gold shrink-0" type="submit">
          <Plus size={14} /> Add
        </button>
      </form>
    </Panel>
  );
}
