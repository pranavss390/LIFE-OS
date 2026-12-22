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
  const max = Math.max(1, target ?? 0, ...values);
  const fill = tone === "green" ? "bg-racing-500" : tone === "oxblood" ? "bg-oxblood-500" : "bg-gold";
  return (
    <div>
      <div className="relative flex items-end gap-1.5" style={{ height }}>
        {target !== undefined && (
          <div className="absolute inset-x-0 border-t border-dashed border-gold/30" style={{ bottom: (target / max) * height }}>
            <span className="absolute -top-4 right-0 font-sans text-[13px] font-semibold text-parchment-muted">goal</span>
          </div>
        )}
        {values.map((v, i) => (
          <div key={i} className="group relative flex h-full flex-1 items-end">
            <motion.div
              className={cn("w-full rounded-t-sm", fill, i === values.length - 1 ? "opacity-100" : "opacity-55")}
              initial={{ height: 0 }}
              whileInView={{ height: Math.max(2, (v / max) * height) }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: i * 0.03, ease: "easeOut" }}
            />
            <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 max-sm:group-last:left-auto max-sm:group-last:right-0 max-sm:group-last:translate-x-0 whitespace-nowrap rounded bg-obsidian-950 px-1.5 py-0.5 text-[13px] tabular text-parchment opacity-0 transition group-hover:opacity-100">
              {format(v)}
            </span>
          </div>
        ))}
      </div>
      {labels && (
        <div className="mt-1.5 flex gap-1.5">
          {labels.map((l, i) => (
            <span key={i} className="flex-1 text-center text-[13px] text-parchment-muted">
              {l}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
