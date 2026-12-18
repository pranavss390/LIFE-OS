"use client";

import { Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Empty } from "@/components/ui/Empty";
import { MiniBars } from "@/components/ui/MiniBars";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { lastNDays, weekdayShort } from "@/lib/utils";

interface Exercise { id: string; name: string; sets: number; reps: number; weight: number }
interface Session { date: string; split: string; exercises: Exercise[] }

/** Personal records (best load and estimated one-rep max) and recent training volume. */
export function TrainingRecords() {
  const [sessions] = useLocalStorage<Record<string, Session>>("workout-sessions", {});
  const [days, setDays] = useState<string[]>([]);
  useEffect(() => setDays(lastNDays(14)), []);

  const prs = new Map<string, { weight: number; reps: number; e1rm: number; date: string }>();
  Object.values(sessions).forEach((s) =>
    s.exercises.forEach((e) => {
      if (!e.weight) return;
      const e1rm = e.weight * (1 + e.reps / 30); // Epley
      const cur = prs.get(e.name);
      if (!cur || e1rm > cur.e1rm) prs.set(e.name, { weight: e.weight, reps: e.reps, e1rm, date: s.date });
    }),
  );
  const board = Array.from(prs.entries()).sort((a, b) => b[1].e1rm - a[1].e1rm);
  const vol = days.map((d) => (sessions[d]?.exercises ?? []).reduce((v, e) => v + e.sets * e.reps * e.weight, 0));
  const count = Object.values(sessions).filter((s) => s.exercises.length).length;

  return (
    <Panel title="Honours Board" eyebrow={`${count} sessions logged`} icon={Trophy} tone="oxblood" delay={0.1}>
      <p className="eyebrow mb-2">Volume · fourteen days</p>
      <MiniBars values={vol} labels={days.map(weekdayShort)} height={90} tone="oxblood" format={(v) => `${v.toLocaleString()} kg`} />
      <p className="eyebrow mb-2 mt-6">Personal records</p>
      {board.length === 0 ? (
        <Empty>Log a loaded lift to open the board.</Empty>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] font-mono uppercase tracking-[0.06em] text-parchment-muted">
              <th className="pb-2 text-left font-medium">Lift</th>
              <th className="pb-2 text-right font-medium">Best set</th>
              <th className="pb-2 text-right font-medium">Est. 1RM</th>
            </tr>
          </thead>
          <tbody>
            {board.map(([name, r], i) => (
              <tr key={name} className="border-t border-parchment/[0.05]">
                <td className="py-2">
                  <span className="mr-2 font-display text-gold/70">{i + 1}.</span>
                  {name}
                </td>
                <td className="py-2 text-right tabular text-parchment-dim">
                  {r.weight} kg × {r.reps}
                </td>
                <td className="py-2 text-right font-display tabular text-gold-light">{Math.round(r.e1rm)} kg</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
