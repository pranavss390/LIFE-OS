"use client";

import { QuoteRotator } from "@/components/ui/QuoteRotator";
import type { Chapter } from "@/lib/chapters";

/**
 * Chapter masthead: title and the running quote on the left, the chapter's
 * painting as a framed plate on the right. Compact, so the work sits above the fold.
 */
export function Hero({ chapter }: { chapter: Chapter }) {
  const Art = chapter.Art;
  return (
    <section className="mb-2 grid gap-6 pb-6 pt-4 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] md:items-end md:gap-10 md:pt-8">
      <div className="min-w-0">
        <p className="eyebrow mb-3 flex items-center gap-2">
          <span className="text-gold">Ch. {chapter.numeral}</span>
          <span aria-hidden className="h-px w-6 bg-parchment/20" />
          <span>{chapter.scene}</span>
        </p>
        <h1 className="max-w-2xl font-display text-[40px] leading-[1.02] tracking-[-0.025em] md:text-[56px]">{chapter.title}</h1>
        <QuoteRotator quotes={chapter.quotes} className="mt-5 max-w-xl" />
      </div>
      <figure className="relative hidden aspect-[1200/420] overflow-hidden rounded border border-parchment/10 md:block">
        <div className="absolute inset-0 opacity-90 saturate-[0.85]">
          <Art />
        </div>
      </figure>
    </section>
  );
}
