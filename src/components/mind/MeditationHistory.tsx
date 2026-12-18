"use client";

import { Award, Hourglass } from "lucide-react";
import { useEffect, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { MiniBars } from "@/components/ui/MiniBars";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { cn, lastNDays, weekdayShort } from "@/lib/utils";

const MILESTONES = [
  { mins: 10, name: "First sitting" },
  { mins: 60, name: "An hour of stillness" },
  { mins: 300, name: "Novice of the stoa" },
  { mins: 1000, name: "Keeper of the inner citadel" },
];

export function MeditationHistory() {
  const [log] = useLocalStorage<Record<string, number>>("meditation-log", {});
  const [days, setDays] = useState<string[]>([]);
  useEffect(() => setDays(lastNDays(14)), []);
  const values = days.map((d) => log[d] ?? 0);
  const total = Object.values(log).reduce((s, n) => s + n, 0);
  const sessionsDays = Object.values(log).filter((n) => n > 0).length;
  let streak = 0;
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] > 0) streak++;
    else if (i === values.length - 1) continue;
    else break;
  }

  return (
    <Panel title="Practice" eyebrow="Fourteen days of sitting" icon={Hourglass} tone="oxblood" delay={0.1}>
      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          ["Total", `${total}m`],
          ["Days sat", `${sessionsDays}`],
          ["Streak", `${streak}`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-parchment/[0.08] bg-obsidian-950/30 p-3">
            <p className="text-[11px] text-parchment-muted">{l}</p>
            <p className="font-display text-2xl tabular text-gold-light">{v}</p>
          </div>
        ))}
      </div>
      <MiniBars values={values} labels={days.map(weekdayShort)} height={90} tone="green" target={10} format={(v) => `${v} min`} />
      <p className="eyebrow mb-2 mt-6">Milestones</p>
      <ul className="space-y-2">
        {MILESTONES.map((m) => {
          const got = total >= m.mins;
          return (
            <li key={m.mins} className={cn("flex items-center gap-3 rounded-lg border px-3 py-2 text-sm", got ? "border-gold/40 bg-gold/[0.06]" : "border-parchment/[0.08] opacity-60")}>
              <Award size={16} className={got ? "text-gold" : "text-parchment-muted"} />
              <span className="flex-1">{m.name}</span>
              <span className="text-xs tabular text-parchment-muted">{m.mins} min</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
