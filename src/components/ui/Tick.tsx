import { cn } from "@/lib/utils";

/** A tick box whose mark is drawn like a pen stroke. The button around it carries the label. */
export function Tick({ on, className }: { on: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("grid h-5 w-5 shrink-0 place-items-center border-[1.5px] transition-colors duration-150", on ? "border-racing-500 bg-racing-500" : "border-parchment/60", className)}>
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-none stroke-obsidian-950 [stroke-width:3]">
        <path d="M2 8.5 6 12.5 14 4" pathLength={1} className={cn("tick-mark", on && "tick-on")} />
      </svg>
    </span>
  );
}

/** Text that a line is drawn through once it is done. */
export function Struck({ on, children }: { on: boolean; children: React.ReactNode }) {
  return <span className={cn("struck", on && "struck-on")}>{on ? <s className="no-underline">{children}</s> : children}</span>;
}
