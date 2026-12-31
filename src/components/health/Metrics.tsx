"use client";

import { useState } from "react";
import { Sparkline } from "@/components/ui/Sparkline";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { cn, dayKey } from "@/lib/utils";

export type MetricKey = "weight" | "bodyFat" | "rhr" | "sleep";
export type Entry = { date: string } & Partial<Record<MetricKey, number>>;

const META: Record<MetricKey, { label: string; short: string; unit: string; goodWhenDown: boolean; step: string; min: number; max: number }> = {
  weight: { label: "Body Weight", short: "Weight", unit: "kg", goodWhenDown: true, step: "any", min: 1, max: 500 },
  bodyFat: { label: "Body Fat", short: "Fat", unit: "%", goodWhenDown: true, step: "any", min: 1, max: 100 },
  rhr: { label: "Resting heart rate", short: "Resting heart", unit: "bpm", goodWhenDown: true, step: "1", min: 20, max: 250 },
  sleep: { label: "Sleep", short: "Sleep", unit: "h", goodWhenDown: false, step: "any", min: 0, max: 24 },
};


export function Metrics() {
  const [entries, setEntries] = useLocalStorage<Entry[]>("metrics", []);
  const [draft, setDraft] = useState<Record<MetricKey, string>>({ weight: "", bodyFat: "", rhr: "", sleep: "" });

  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));

  const log = (e: React.FormEvent) => {
    e.preventDefault();
    const today = dayKey();
    const patch: Partial<Record<MetricKey, number>> = {};
    (Object.keys(draft) as MetricKey[]).forEach((k) => {
      if (draft[k] !== "") patch[k] = Number(draft[k]);
    });
    if (!Object.keys(patch).length) return;
    setEntries((all) => {
      const existing = all.find((x) => x.date === today);
      return existing ? all.map((x) => (x.date === today ? { ...x, ...patch } : x)) : [...all, { date: today, ...patch }];
    });
    setDraft({ weight: "", bodyFat: "", rhr: "", sleep: "" });
  };

  return (
    <section>
      <form onSubmit={log} className="mb-14 grid grid-cols-2 items-end gap-x-6 gap-y-4 sm:grid-cols-5">
        {(Object.keys(META) as MetricKey[]).map((k) => (
          <input
            key={k}
            type="number"
            step={META[k].step}
            min={META[k].min}
            max={META[k].max}
            aria-label={`${META[k].label} in ${META[k].unit}`}
            className="input tabular"
            placeholder={`${META[k].short}, ${META[k].unit}`}
            title={META[k].label}
            value={draft[k]}
            onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
          />
        ))}
        <button className="btn-gold col-span-2 sm:col-span-1" type="submit">
          Log today
        </button>
      </form>

      <div className="grid gap-x-16 gap-y-14 sm:grid-cols-2">
        {(Object.keys(META) as MetricKey[]).map((k) => {
          const values = sorted.filter((e) => e[k] !== undefined).slice(-30).map((e) => e[k] as number);
          const latest = values[values.length - 1];
          const prev = values[values.length - 2];
          const delta = latest !== undefined && prev !== undefined ? latest - prev : 0;
          const good = META[k].goodWhenDown ? delta < 0 : delta > 0;
          return (
            <div key={k}>
              <p className="font-sans text-[15px] font-semibold">{META[k].label}</p>
              {latest === undefined ? (
                <p className="mt-2 text-[19px] text-parchment-dim">Not logged yet.</p>
              ) : (
                <div className="mt-1 flex items-end justify-between gap-6">
                  <div className="shrink-0">
                    <p className="font-headline text-[72px] leading-none tabular">
                      {latest}
                      <span className="ml-2 text-[24px] text-parchment-muted">{META[k].unit}</span>
                    </p>
                    <p className={cn("mt-1 font-sans text-[14px]", delta === 0 ? "text-parchment-dim" : good ? "text-racing-500" : "text-oxblood-500")}>
                      {values.length < 2 ? "First entry" : delta === 0 ? "No change" : `${delta > 0 ? "Up" : "Down"} ${Math.abs(delta).toFixed(k === "rhr" ? 0 : 1)} ${META[k].unit} since last time`}
                    </p>
                  </div>
                  <Sparkline values={values} color="rgb(var(--c-parchment))" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
