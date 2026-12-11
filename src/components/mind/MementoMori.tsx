"use client";

import { motion } from "framer-motion";
import { Skull } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Panel } from "@/components/ui/Panel";
import { useLocalStorage } from "@/hooks/useLocalStorage";

const WEEK = 7 * 864e5;

/** A life in weeks: each square is one week; the gold ones are spent. */
export function MementoMori() {
  const [birth, setBirth] = useLocalStorage<string>("memento-birth", "2000-01-01");
  const [years, setYears] = useLocalStorage<number>("memento-years", 80);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);

  const born = new Date(birth + "T00:00:00").getTime();
  const total = years * 52;
  const lived = now && !Number.isNaN(born) ? Math.max(0, Math.min(total, Math.floor((now - born) / WEEK))) : 0;
  const pct = total ? lived / total : 0;

  const cols = 52;
  const cell = 9;
  const gap = 2;
  const rects = useMemo(() => {
    const out: React.ReactNode[] = [];
    for (let i = 0; i < total; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = c * (cell + gap) + (c >= 26 ? 4 : 0);
      const y = r * (cell + gap) + Math.floor(r / 10) * 6;
      const state = i < lived ? "past" : i === lived ? "now" : "future";
      out.push(
        <rect
          key={i}
          x={x}
          y={y}
          width={cell}
          height={cell}
          rx={1.5}
          style={
            state === "past"
              ? { fill: "rgb(var(--c-gold) / 0.85)" }
              : state === "now"
                ? { fill: "rgb(var(--c-oxblood-500))" }
                : { fill: "none", stroke: "rgb(var(--c-parchment) / 0.14)" }
          }
          className={state === "now" ? "animate-pulse" : undefined}
        />,
      );
    }
    return out;
  }, [total, lived]);

  const width = cols * (cell + gap) + 4;
  const height = years * (cell + gap) + Math.floor(years / 10) * 6;

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <Panel title="A Life in Weeks" eyebrow={`${lived.toLocaleString()} of ${total.toLocaleString()} weeks`} icon={Skull}>
        <div className="overflow-x-auto">
          <svg viewBox={`-26 -16 ${width + 30} ${height + 20}`} className="mx-auto block w-full min-w-[520px] max-w-[760px]" aria-label="Weeks of life">
            {Array.from({ length: Math.floor(years / 10) + 1 }).map((_, d) => (
              <text key={d} x={-8} y={d * 10 * (cell + gap) + d * 6 + cell} textAnchor="end" style={{ fill: "rgb(var(--c-parchment-muted))", fontSize: 9 }}>
                {d * 10}
              </text>
            ))}
            <text x={0} y={-6} style={{ fill: "rgb(var(--c-parchment-muted))", fontSize: 9 }}>
              Week 1 →
            </text>
            {rects}
          </svg>
        </div>
      </Panel>
      <div className="space-y-6">
        <Panel title="Your Span" eyebrow="Settings" icon={Skull} tone="oxblood" delay={0.05}>
          <label className="block text-sm">
            <span className="eyebrow">Date of birth</span>
            <input type="date" className="input mt-1" value={birth} onChange={(e) => setBirth(e.target.value)} />
          </label>
          <label className="mt-3 block text-sm">
            <span className="eyebrow">Years to plan for · {years}</span>
            <input type="range" min={50} max={100} value={years} onChange={(e) => setYears(Number(e.target.value))} className="mt-2 w-full accent-gold" />
          </label>
          <div className="mt-5">
            <div className="mb-1 flex justify-between text-xs text-parchment-muted">
              <span>Spent</span>
              <span>{(pct * 100).toFixed(1)}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-obsidian-600">
              <motion.div className="h-full bg-gradient-to-r from-gold-dark to-gold-light" animate={{ width: `${pct * 100}%` }} />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl border border-gold/10 p-3">
              <p className="font-display text-2xl tabular text-gold-light">{(total - lived).toLocaleString()}</p>
              <p className="text-[11px] text-parchment-muted">weeks remain</p>
            </div>
            <div className="rounded-xl border border-gold/10 p-3">
              <p className="font-display text-2xl tabular text-gold-light">{Math.round((total - lived) / 52)}</p>
              <p className="text-[11px] text-parchment-muted">summers left</p>
            </div>
          </div>
        </Panel>
        <Panel title="Memento Mori" eyebrow="Remember you must die" icon={Skull} delay={0.1}>
          <blockquote className="font-serif text-xl italic leading-snug">
            “You could leave life right now. Let that determine what you do and say and think.”
          </blockquote>
          <p className="mt-2 text-[11px] uppercase tracking-[0.25em] text-gold">— Marcus Aurelius · Meditations</p>
          <p className="mt-4 text-sm leading-relaxed text-parchment-dim">
            Not a morbid exercise: a clarifying one. Each gold square is a week already given. The pulsing square is this one — spend it on
            what you would defend.
          </p>
        </Panel>
      </div>
    </div>
  );
}
