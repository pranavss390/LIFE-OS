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
      ? "from-racing-700 to-racing-500"
      : tone === "oxblood"
        ? "from-oxblood-900 to-oxblood-500"
        : "from-gold-dark to-gold-light";
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-obsidian-600/70", className)}>
      <motion.div
        className={cn("h-full rounded-full bg-gradient-to-r", fill)}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ type: "spring", stiffness: 120, damping: 20 }}
      />
    </div>
  );
}
