"use client";

import { BarChart3 } from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { MiniBars } from "@/components/ui/MiniBars";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { lastNDays, weekdayShort } from "@/lib/utils";
import { useEffect, useState } from "react";

export function FocusHistory() {
  const [log] = useLocalStorage<Record<string, number>>("pomodoro-log", {});
  const [dur] = useLocalStorage<Record<string, number>>("pomodoro-durations", { focus: 25, short: 5, long: 15 });
  const [days, setDays] = useState<string[]>([]);
  useEffect(() => setDays(lastNDays(14)), []);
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
    <Panel title="The Ledger of Hours" eyebrow="Last fourteen days" icon={BarChart3} delay={0.1}>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["This week", `${((week * focus) / 60).toFixed(1)}h`],
          ["All time", `${((total * focus) / 60).toFixed(1)}h`],
          ["Best day", `${best}`],
          ["Day streak", `${streak}`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-parchment/[0.08] bg-obsidian-950/30 p-3">
            <p className="text-[11px] text-parchment-muted">{l}</p>
            <p className="font-display text-2xl tabular text-gold-light">{v}</p>
          </div>
        ))}
      </div>
      <MiniBars values={values} labels={days.map(weekdayShort)} height={140} target={4} format={(v) => `${v} sessions`} />
      <p className="mt-6 font-serif text-[15px] italic leading-relaxed text-parchment-dim">
        Four focused sessions a day is a serious scholar&apos;s day. Two long rests are not a failure of will — they are how the
        memory consolidates what you read.
      </p>
    </Panel>
  );
}
