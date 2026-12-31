import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface PanelProps {
  title?: string;
  /** A line of detail under the title */
  eyebrow?: string;
  /** Kept for callers; titles stand on their own without one */
  icon?: LucideIcon;
  action?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
  delay?: number;
}

/** A story on the page: a headline, a line under it, then the body. No box and no rule; the space around it does the work. */
export function Panel({ title, eyebrow, action, className, bodyClassName, children }: PanelProps) {
  const line = eyebrow?.trim();
  return (
    <section className={cn("relative flex min-w-0 flex-col", className)}>
      {(title || action || line) && (
        <header className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3 sm:flex-nowrap">
          <div className="min-w-0 max-sm:flex-[1_1_9rem]">
            {title && <h2 className="font-headline text-[34px] font-normal leading-none tracking-[-0.01em]">{title}</h2>}
            {line && <p className={cn("font-sans text-[14px] text-parchment-dim", title && "mt-1.5")}>{line}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cn("flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}
