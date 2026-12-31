"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Small HTML bar chart: one bar per value, optional labels underneath, last bar highlighted. */
export function MiniBars({
  values,
  labels,
  height = 96,
  tone = "gold",
  target,
  format = (v: number) => String(v),
}: {
  values: number[];
  labels?: string[];
  height?: number;
  tone?: "gold" | "green" | "oxblood";
  target?: number;
  format?: (v: number) => string;
}) {
  if (values.length && values.every((v) => !v)) return <p className="text-[19px] text-parchment-dim">Nothing in these days yet.</p>;
  const max = Math.max(1, target ?? 0, ...values);
  const last = tone === "green" ? "bg-racing-500" : tone === "oxblood" ? "bg-oxblood-500" : "bg-gold";
  return (
    <div>
      <div className="relative flex items-end gap-1" style={{ height }}>
        {target !== undefined && (
          <div className="absolute inset-x-0 z-10 border-t border-parchment/50" style={{ bottom: (target / max) * height }}>
            <span className="absolute -top-4 right-0 font-sans text-[13px] text-parchment-dim">Goal</span>
          </div>
        )}
        {values.map((v, i) => (
          <div key={i} className="group relative flex h-full flex-1 items-end">
            <motion.div
              className={cn("w-full", i === values.length - 1 ? last : v ? "bg-parchment" : "bg-obsidian-600")}
              initial={{ height: 0 }}
              animate={{ height: Math.max(2, (v / max) * height) }}
              transition={{ duration: 0.3, delay: i * 0.012, ease: "easeOut" }}
            />
            <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 max-sm:group-last:left-auto max-sm:group-last:right-0 max-sm:group-last:translate-x-0 whitespace-nowrap bg-parchment px-1.5 font-sans py-0.5 text-[13px] tabular text-obsidian opacity-0 transition group-hover:opacity-100">
              {format(v)}
            </span>
          </div>
        ))}
      </div>
      {labels && (
        <div className="mt-2 flex gap-1 font-sans">
          {labels.map((l, i) => (
            <span key={i} className="font-sans flex-1 text-center text-[13px] text-parchment-muted">
              {l}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
