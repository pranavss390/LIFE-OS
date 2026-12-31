"use client";

import { BarChart3 } from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { MiniBars } from "@/components/ui/MiniBars";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useToday } from "@/hooks/useToday";
import { lastNDays, weekdayShort } from "@/lib/utils";

export function FocusHistory() {
  const [log] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const [dur] = useLocalStorage<Record<string, number>>("pomodoro-durations", { focus: 25, short: 5, long: 15 });
  const today = useToday();
  const days = today ? lastNDays(14) : [];
  const values = days.map((d) => log[d] ?? 0);
  const total = Object.values(log).reduce((s, n) => s + n, 0);
  const week = values.slice(-7).reduce((s, n) => s + n, 0);
  const best = Math.max(0, ...Object.values(log));
  let streak = 0;
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] > 0) streak++;
    else if (i === values.length - 1) continue;
    else break;
  }
  const focus = dur.focus ?? 25;

  return (
    <Panel title="The last fourteen days" icon={BarChart3} delay={0.1}>
      <div className="mb-9 flex flex-wrap gap-x-12 gap-y-6">
        {[
          ["This week", `${((week * focus) / 60).toFixed(1)} h`],
          ["All time", `${((total * focus) / 60).toFixed(1)} h`],
          ["Best day", `${best}`],
          ["Day streak", `${streak}`],
        ].map(([l, v]) => (
          <div key={l}>
            <p className="font-headline text-[44px] leading-none">{v}</p>
            <p className="mt-1 font-sans text-[14px] text-parchment-dim">{l}</p>
          </div>
        ))}
      </div>
      <MiniBars values={values} labels={days.map(weekdayShort)} height={190} target={4} format={(v) => `${v} sessions`} />
    </Panel>
  );
}
