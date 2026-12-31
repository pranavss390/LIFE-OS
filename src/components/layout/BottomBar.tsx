"use client";

import { CHAPTERS, type Chapter } from "@/lib/chapters";
import { cn } from "@/lib/utils";

/** Phones: the five chapters under the thumb. Wider screens have them in the masthead. */
export function BottomBar({ active }: { active: Chapter }) {
  return (
    <nav aria-label="Chapters" className="front fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t-[1.5px] border-parchment bg-obsidian pb-[env(safe-area-inset-bottom)] md:hidden">
      {CHAPTERS.map((c) => {
        const on = c.id === active.id;
        return (
          <a key={c.id} href={`#${c.id}`} aria-current={on ? "page" : undefined} className={cn("flex h-[var(--bar-h)] flex-col items-center justify-center gap-1 font-sans text-[13px] font-semibold leading-none transition-colors", on ? "text-gold" : "text-parchment-dim")}>
            <c.icon size={20} strokeWidth={on ? 2.2 : 1.7} aria-hidden />
            {c.short}
          </a>
        );
      })}
    </nav>
  );
}
