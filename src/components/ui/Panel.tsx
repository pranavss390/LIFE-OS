"use client";

import { motion, useReducedMotion } from "framer-motion";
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

/**
 * A story on the front page: a column rule, a kicker, a headline and the body.
 * No box around it; columns sit side by side like a printed page.
 */
export function Panel({ title, eyebrow, icon: Icon, action, tone = "default", className, bodyClassName, children, delay = 0 }: PanelProps) {
  const reduce = useReducedMotion();
  const rule = tone === "green" ? "border-racing-500" : tone === "oxblood" ? "border-gold" : "border-parchment";
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -60px 0px" }}
      transition={{ duration: 0.8, delay: Math.min(delay, 0.3), ease: [0.16, 1, 0.3, 1] }}
      className={cn("relative flex flex-col border-t-2", rule, className)}
    >
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 pt-3">
          <div className="min-w-0">
            {eyebrow && (
              <p className="eyebrow mb-1 flex items-center gap-1.5">
                {Icon && <Icon size={13} strokeWidth={2} className="shrink-0" />}
                {eyebrow}
              </p>
            )}
            {title && <h2 className="font-display text-[26px] font-extrabold leading-[1.05] tracking-[-0.02em]">{title}</h2>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cn("flex-1 pb-2 pt-4", bodyClassName)}>{children}</div>
    </motion.section>
  );
}
