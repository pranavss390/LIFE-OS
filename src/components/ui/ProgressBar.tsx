"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function ProgressBar({
  value,
  tone = "gold",
  className,
}: {
  value: number; // 0–1
  tone?: "gold" | "green" | "oxblood";
  className?: string;
}) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  const fill =
    tone === "green"
      ? "bg-racing-500"
      : tone === "oxblood"
        ? "bg-oxblood-500"
        : "bg-parchment";
  return (
    <div className={cn("h-1.5 w-full overflow-hidden border border-parchment/60", className)}>
      <motion.div
        className={cn("h-full", fill)}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      />
    </div>
  );
}
