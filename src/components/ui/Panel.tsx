"use client";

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
  /** kept for callers; panels no longer animate in */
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
}: PanelProps) {
  const toneClass = tone === "green" ? "glass-green" : tone === "oxblood" ? "glass-oxblood" : "glass";
  return (
    <section className={cn(toneClass, "flex flex-col overflow-hidden", className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 border-b border-parchment/[0.07] px-5 pb-3.5 pt-4">
          <div className="min-w-0">
            {eyebrow && (
              <p className="eyebrow mb-1 flex items-center gap-1.5">
                {Icon && <Icon size={12} strokeWidth={1.75} className="shrink-0" />}
                {eyebrow}
              </p>
            )}
            {title && (
              <h2 className="flex items-center gap-2 font-display text-[19px] leading-tight tracking-[-0.01em]">
                {Icon && !eyebrow && <Icon size={15} strokeWidth={1.75} className="shrink-0 text-parchment-muted" />}
                {title}
              </h2>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cn("flex-1 p-5", bodyClassName)}>{children}</div>
    </section>
  );
}
