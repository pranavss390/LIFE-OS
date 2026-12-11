"use client";

import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface PanelProps {
  title?: string;
  eyebrow?: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  tone?: "default" | "green" | "oxblood";
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
  delay?: number;
}

export function Panel({
  title,
  eyebrow,
  icon: Icon,
  action,
  tone = "default",
  className,
  bodyClassName,
  children,
  delay = 0,
}: PanelProps) {
  const toneClass = tone === "green" ? "glass-green" : tone === "oxblood" ? "glass-oxblood" : "glass";
  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cn(toneClass, "flex flex-col overflow-hidden", className)}
    >
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="flex items-center gap-3">
            {Icon && (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gold/25 bg-gold/[0.06] text-gold">
                <Icon size={17} strokeWidth={1.6} />
              </span>
            )}
            <div>
              {eyebrow && <p className="eyebrow mb-0.5">{eyebrow}</p>}
              {title && <h2 className="font-display text-xl leading-tight">{title}</h2>}
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cn("flex-1 p-5", bodyClassName)}>{children}</div>
    </motion.section>
  );
}
