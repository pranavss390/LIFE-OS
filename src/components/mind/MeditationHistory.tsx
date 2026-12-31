"use client";

import { Hourglass } from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { MiniBars } from "@/components/ui/MiniBars";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useToday } from "@/hooks/useToday";
import { cn, lastNDays, weekdayShort } from "@/lib/utils";

const MILESTONES = [
  { mins: 10, name: "First sitting" },
  { mins: 60, name: "An hour of stillness" },
  { mins: 300, name: "Novice of the stoa" },
  { mins: 1000, name: "Keeper of the inner citadel" },
];

export function MeditationHistory() {
  const [log] = useLocalStorage<Record<string, number>>("meditation-log", {});
  const today = useToday();
  const days = today ? lastNDays(14) : [];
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
    <Panel title="Your practice" eyebrow="Minutes sat, last fourteen days" icon={Hourglass} delay={0.1}>
      <div className="mb-9 flex flex-wrap gap-x-12 gap-y-6">
        {[
          ["Total", `${total} min`],
          ["Days sat", `${sessionsDays}`],
          ["Streak", `${streak}`],
        ].map(([l, v]) => (
          <div key={l}>
            <p className="font-headline text-[44px] leading-none">{v}</p>
            <p className="mt-1 font-sans text-[14px] text-parchment-dim">{l}</p>
          </div>
        ))}
      </div>
      <MiniBars values={values} labels={days.map(weekdayShort)} height={130} tone="green" target={10} format={(v) => `${v} min`} />
      <p className="eyebrow mb-2 mt-6">Milestones</p>
      <ul className="space-y-2">
        {MILESTONES.map((m) => {
          const got = total >= m.mins;
          return (
            <li key={m.mins} className={cn("flex items-baseline gap-3 text-[18px]", !got && "text-parchment-muted")}>
              <span className="flex-1">{m.name}</span>
              <span className="font-sans text-xs tabular text-parchment-muted">{got ? "Reached" : `${m.mins.toLocaleString()} min`}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
