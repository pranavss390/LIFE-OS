"use client";

import { CHAPTERS, type Chapter } from "@/lib/chapters";
import { cn } from "@/lib/utils";
import { Contents, openContents } from "./Contents";

/** Phones: the five chapters under the thumb. Tapping the one you are in lists everything in it. Wider screens have them in the masthead. */
export function BottomBar({ active }: { active: Chapter }) {
  return (
    <>
      <nav aria-label="Chapters" className="front fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t-[1.5px] border-parchment bg-obsidian pb-[env(safe-area-inset-bottom)] md:hidden">
        {CHAPTERS.map((c) => {
          const on = c.id === active.id;
          return (
            <a
              key={c.id}
              href={`#${c.id}`}
              aria-current={on ? "page" : undefined}
              onClick={(e) => {
                if (!on || c.workspace) return;
                e.preventDefault();
                openContents();
              }}
              className={cn("relative flex h-[var(--bar-h)] flex-col items-center justify-center gap-1 font-sans text-[13px] font-semibold leading-none transition-colors", on ? "text-parchment" : "text-parchment-muted")}
            >
              {on && <span className="absolute inset-x-3 -top-px h-[3px] bg-parchment" aria-hidden />}
              <c.icon size={20} strokeWidth={on ? 2.3 : 1.7} aria-hidden />
              {c.short}
            </a>
          );
        })}
      </nav>
      <Contents chapter={active} />
    </>
  );
}
