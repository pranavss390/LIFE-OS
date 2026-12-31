"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";

const WEEK = 7 * 864e5;

/** A life in weeks: each square is one week; the solid ones are spent. */
export function MementoMori() {
  const [birth] = useLocalStorage<string>("memento-birth", "2000-01-01");
  const [years] = useLocalStorage<number>("memento-years", 80);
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
          style={
            state === "past"
              ? { fill: "rgb(var(--c-parchment))" }
              : state === "now"
                ? { fill: "rgb(var(--c-oxblood-500))" }
                : { fill: "rgb(var(--c-obsidian-600))" }
          }
        />,
      );
    }
    return out;
  }, [total, lived]);

  const width = cols * (cell + gap) + 4;
  const height = years * (cell + gap) + Math.floor(years / 10) * 6;

  return (
    <div className="grid gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
      <section className="lg:sticky lg:top-[calc(var(--nav-h)+90px)] lg:self-start">
        <p className="-ml-[0.03em] font-headline text-[clamp(84px,12vw,176px)] leading-[0.86] tracking-[-0.03em]">{(total - lived).toLocaleString()}</p>
        <p className="mt-4 text-[24px] leading-snug">weeks remain of {total.toLocaleString()}. That is about {Math.round((total - lived) / 52)} summers.</p>
        <p className="mt-4 text-[19px] leading-relaxed text-parchment-dim">
          Each solid square is a week already spent, {(pct * 100).toFixed(1)}% so far. The red one is this week. Spend it on what you would defend.
        </p>
        <p className="mt-5 font-sans text-[14px] text-parchment-dim">
          Born {new Date(birth + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}, planning for {years} years.{" "}
          <a href="#mind-settings" className="font-semibold text-parchment underline underline-offset-4 hover:text-gold">
            Change
          </a>
        </p>
        <blockquote className="mt-12 max-w-[440px]">
          <p className="font-serif text-[23px] italic leading-snug">“You could leave life right now. Let that determine what you do and say and think.”</p>
          <footer className="mt-2 font-sans text-[14px] text-parchment-dim">Marcus Aurelius, Meditations</footer>
        </blockquote>
      </section>
      <section aria-label="A life in weeks">
        <div className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold" tabIndex={0} role="group" aria-label="Weeks of life, scrolls sideways">
          <svg viewBox={`-26 -16 ${width + 30} ${height + 20}`} className="block w-full min-w-[520px]" role="img" aria-label={`${lived.toLocaleString()} of ${total.toLocaleString()} weeks lived`}>
            {Array.from({ length: Math.floor(years / 10) + 1 }).map((_, d) => (
              <text key={d} x={-8} y={d * 10 * (cell + gap) + d * 6 + cell} textAnchor="end" style={{ fill: "rgb(var(--c-parchment-muted))", fontSize: 9 }}>
                {d * 10}
              </text>
            ))}
            {rects}
          </svg>
        </div>
        <p className="mt-3 font-sans text-[14px] text-parchment-dim">One row is a year, one square a week. The numbers are your age.</p>
      </section>
    </div>
  );
}
