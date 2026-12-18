"use client";

import { Activity, ArrowDownRight, ArrowUpRight, HeartPulse, Moon, Percent, Scale } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { Sparkline } from "@/components/ui/Sparkline";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { cn, dayKey } from "@/lib/utils";

type MetricKey = "weight" | "bodyFat" | "rhr" | "sleep";
type Entry = { date: string } & Partial<Record<MetricKey, number>>;

const META: Record<MetricKey, { label: string; short: string; unit: string; icon: typeof Scale; goodWhenDown: boolean; step: string }> = {
  weight: { label: "Body Weight", short: "Weight", unit: "kg", icon: Scale, goodWhenDown: true, step: "0.1" },
  bodyFat: { label: "Body Fat", short: "Fat", unit: "%", icon: Percent, goodWhenDown: true, step: "0.1" },
  rhr: { label: "Resting HR", short: "RHR", unit: "bpm", icon: HeartPulse, goodWhenDown: true, step: "1" },
  sleep: { label: "Sleep", short: "Sleep", unit: "h", icon: Moon, goodWhenDown: false, step: "0.25" },
};

function seed(): Entry[] {
  const out: Entry[] = [];
  const base = new Date();
  for (let i = 13; i >= 1; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    out.push({
      date: dayKey(d),
      weight: +(80.4 - (13 - i) * 0.12 + Math.sin(i) * 0.3).toFixed(1),
      bodyFat: +(17.2 - (13 - i) * 0.05).toFixed(1),
      rhr: Math.round(58 - (13 - i) * 0.2 + Math.cos(i) * 2),
      sleep: +(7 + Math.sin(i * 1.7) * 0.8).toFixed(2),
    });
  }
  return out;
}

export function Metrics() {
  const [entries, setEntries] = useLocalStorage<Entry[]>("metrics", seed());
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
    <Panel title="Physical Metrics" eyebrow="Last 30 entries" icon={Activity} delay={0.15}>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(META) as MetricKey[]).map((k) => {
          const series = sorted.filter((e) => e[k] !== undefined).slice(-30);
          const values = series.map((e) => e[k] as number);
          const latest = values[values.length - 1];
          const prev = values[values.length - 2];
          const delta = latest !== undefined && prev !== undefined ? latest - prev : 0;
          const good = delta === 0 ? null : META[k].goodWhenDown ? delta < 0 : delta > 0;
          const Icon = META[k].icon;
          return (
            <div key={k} className="rounded-xl border border-parchment/[0.08] bg-obsidian-950/30 p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs text-parchment-muted">
                  <Icon size={13} className="text-gold/70" /> {META[k].label}
                </p>
                {delta !== 0 && (
                  <span className={cn("flex items-center text-[11px] tabular", good ? "text-racing-500" : "text-oxblood-500")}>
                    {delta > 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                    {Math.abs(delta).toFixed(k === "rhr" ? 0 : 1)}
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-end justify-between gap-2">
                <p className="font-display text-3xl tabular">
                  {latest !== undefined ? latest : "—"}
                  <span className="ml-1 text-sm text-parchment-muted">{META[k].unit}</span>
                </p>
                <Sparkline values={values} color={k === "sleep" ? "rgb(var(--c-racing-500))" : "rgb(var(--c-gold))"} />
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={log} className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {(Object.keys(META) as MetricKey[]).map((k) => (
          <input
            key={k}
            type="number"
            step={META[k].step}
            className="input tabular"
            placeholder={`${META[k].short} · ${META[k].unit}`}
            title={META[k].label}
            value={draft[k]}
            onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
          />
        ))}
        <button className="btn-gold col-span-2 sm:col-span-1" type="submit">
          Log today
        </button>
      </form>
    </Panel>
  );
}
