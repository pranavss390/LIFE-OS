"use client";

import { Panel } from "@/components/ui/Panel";
import { MiniBars } from "@/components/ui/MiniBars";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useToday } from "@/hooks/useToday";
import { lastNDays, weekdayShort } from "@/lib/utils";

interface Exercise { id: string; name: string; sets: number; reps: number; weight: number }
interface Session { date: string; split: string; exercises: Exercise[] }

/** Personal records (best load and estimated one-rep max) and recent training volume. */
export function TrainingRecords() {
  const [sessions] = useLocalStorage<Record<string, Session>>("workout-sessions", {});
  const today = useToday();
  const days = today ? lastNDays(14) : [];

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
    <div className="mt-4 grid gap-x-16 gap-y-14 lg:grid-cols-[1.2fr_1fr]">
      <Panel title="Weight moved" eyebrow={`Last fourteen days, ${count} ${count === 1 ? "session" : "sessions"} logged in all`}>
        <MiniBars values={vol} labels={days.map(weekdayShort)} height={170} format={(v) => `${v.toLocaleString()} kg`} />
      </Panel>
      <Panel title="Personal records" eyebrow="Best set, and the single lift it suggests">
        {board.length === 0 ? (
          <p className="text-[19px] text-parchment-dim">Log a lift with a weight and your best goes here.</p>
        ) : (
          <ul className="space-y-4">
            {board.map(([name, r]) => (
              <li key={name} className="flex items-end justify-between gap-4">
                <span className="min-w-0">
                  <span className="block text-[21px] leading-tight [overflow-wrap:anywhere]">{name}</span>
                  <span className="font-sans text-[14px] tabular text-parchment-dim">
                    {r.weight} kg for {r.reps}
                  </span>
                </span>
                <span className="shrink-0 font-headline text-[34px] leading-none tabular">{Math.round(r.e1rm)} kg</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
