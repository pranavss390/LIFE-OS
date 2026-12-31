"use client";

import { QuoteRotator } from "@/components/ui/QuoteRotator";
import { useNow } from "@/hooks/useNow";
import { type Chapter, type Module } from "@/lib/chapters";
import { cn, dayKey } from "@/lib/utils";
import { CommandFront } from "./front/CommandFront";
import { DESKS } from "./front/desks";
import { Lead } from "./front/Lead";

/** Every other chapter: its picture and headline, then each section with what is true of it now. */
function ChapterFront({ chapter }: { chapter: Chapter }) {
  const now = useNow(60_000);
  const { lead, facts } = DESKS[chapter.id]();
  const sections = chapter.modules.filter((m) => !m.settings);
  return (
    <section className={cn("mb-14", !now && "min-h-[100svh]")} suppressHydrationWarning>
      <Lead scene={chapter.scene} now={now} today={now ? dayKey(now) : ""} story={lead} />
      {/* after the clock is known, so the headline above has its height and nothing below it jumps */}
      <div className={cn("mt-10 grid gap-x-14 gap-y-10 lg:grid-cols-[2.4fr_1fr]", !now && "invisible absolute")}>
        <ul className={cn("grid content-start gap-x-10 gap-y-7 sm:grid-cols-2", sections.length > 4 && "md:grid-cols-3")}>
          {sections.map((m) => (
            <li key={m.id}>
              <a href={`#${chapter.id}-${m.id}`} className="group block">
                <span className="block font-headline text-[27px] leading-none group-hover:text-gold">{m.label}</span>
                <span className="mt-1.5 block text-[17px] leading-snug text-parchment-dim">{facts[m.id] ?? m.blurb}</span>
              </a>
            </li>
          ))}
        </ul>
        <QuoteRotator quotes={chapter.quotes} />
      </div>
    </section>
  );
}

export function FrontPage({ chapter }: { chapter: Chapter }) {
  return chapter.id === "command" ? <CommandFront /> : <ChapterFront key={chapter.id} chapter={chapter} />;
}

/** A section's title, with its live line in place of a fixed description. */
export function SectionHead({ chapter, mod }: { chapter: Chapter; mod: Module }) {
  const { facts } = DESKS[chapter.id]();
  return (
    <header className="mb-9 max-md:mb-7" suppressHydrationWarning>
      <h2 className="font-headline text-[44px] font-normal leading-[0.98] tracking-[-0.012em] md:text-[60px]">
        {mod.label}
        {mod.pro && <span className="ml-3 align-super font-sans text-[14px] font-semibold tracking-normal text-gold">Pro</span>}
      </h2>
      <p className="mt-2.5 max-w-[44em] text-[18px] leading-snug text-parchment-dim md:text-[20px]">{facts[mod.id] ?? mod.blurb}</p>
    </header>
  );
}

/** Above the notebook: the picture and title, kept short so the pages stay close. */
export function WorkspaceHead({ chapter }: { chapter: Chapter }) {
  const now = useNow(60_000);
  const { lead } = DESKS[chapter.id]();
  return (
    <div className="mb-10" suppressHydrationWarning>
      <Lead short scene={chapter.scene} now={now} today="" story={lead} />
    </div>
  );
}
