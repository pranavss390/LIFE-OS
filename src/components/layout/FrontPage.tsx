"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { Rise } from "@/components/ui/Rise";
import { QuoteRotator } from "@/components/ui/QuoteRotator";
import { cn } from "@/lib/utils";
import { CommandFront } from "./front/CommandFront";
import { ART_VARS } from "@/lib/themes";
import { CHAPTERS, type Chapter } from "@/lib/chapters";

/** The press photo: the chapter painting behind a ruled frame, unmasked on load and drifting with scroll. */
function PressPhoto({ chapter, caption, className }: { chapter: Chapter; caption: React.ReactNode; className?: string }) {
  const Art = chapter.Art;
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? ["0%", "0%"] : ["-7%", "7%"]);
  return (
    <motion.figure
      ref={ref}
      initial={{ clipPath: "inset(0 0 100% 0)" }}
      animate={{ clipPath: "inset(0 0 0% 0)" }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className={cn("m-0", className)}
    >
      <div className="relative aspect-[16/9] overflow-hidden">
        <motion.div suppressHydrationWarning style={{ y, ...ART_VARS }} className="press-photo absolute -inset-y-[10%] inset-x-0">
          <Art />
        </motion.div>
      </div>
      <figcaption className="mt-2 font-display text-[14px] italic text-parchment-muted">{caption}</figcaption>
    </motion.figure>
  );
}

function ColumnHead({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 border-b border-parchment/40 pb-2 font-display text-[26px] font-extrabold leading-none tracking-[-0.02em]">{children}</h2>;
}

/* ---------- Every other chapter: index, lead story, elsewhere ---------- */

function ChapterFront({ chapter }: { chapter: Chapter }) {
  const others = CHAPTERS.filter((c) => c.id !== chapter.id);
  return (
    <section className="mb-10 pt-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-12 md:gap-0">
        <article className="min-w-0 md:order-2 md:col-span-6 md:border-x md:border-parchment/40 md:px-7">
          <p className="mb-2 font-sans text-[13px] font-semibold text-parchment-dim">
            Chapter {chapter.numeral} · {chapter.scene}
          </p>
          <Rise key={chapter.id} text={chapter.title} className="font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-[58px] lg:text-[72px]" />
          <QuoteRotator quotes={chapter.quotes} className="mt-5 max-w-xl" />
          <PressPhoto chapter={chapter} className="mt-6" caption={`${chapter.scene}. Illustration for Sepra.`} />
        </article>

        <aside className="min-w-0 md:order-1 md:col-span-3 md:pr-7">
          <ColumnHead>In this chapter</ColumnHead>
          <ol>
            {chapter.modules.map((m, i) => (
              <li key={m.id} className="border-b border-parchment/25">
                <a href={`#${chapter.id}-${m.id}`} className="group grid grid-cols-[28px_1fr] gap-2 py-2.5">
                  <span className="pt-0.5 font-sans text-[13px] font-semibold text-parchment-muted">p. {i + 1}</span>
                  <span className="min-w-0">
                    <span className="block text-[16.5px] font-bold leading-snug group-hover:text-gold">{m.label}</span>
                    <span className="block text-[14px] italic leading-snug text-parchment-muted">{m.blurb}</span>
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </aside>

        <aside className="min-w-0 md:order-3 md:col-span-3 md:pl-7">
          <ColumnHead>Elsewhere</ColumnHead>
          <ul>
            {others.map((c) => (
              <li key={c.id} className="border-b border-parchment/25 last:border-0">
                <a href={`#${c.id}`} className="group flex gap-3 py-2.5">
                  <span className="w-7 shrink-0 font-display text-[22px] font-extrabold leading-none">{c.numeral}</span>
                  <span className="min-w-0">
                    <span className="block text-[16.5px] font-bold leading-snug group-hover:text-gold">{c.title}</span>
                    <span className="block text-[14px] italic text-parchment-muted">{c.scene}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </section>
  );
}

export function FrontPage({ chapter }: { chapter: Chapter }) {
  return chapter.id === "command" ? <CommandFront /> : <ChapterFront chapter={chapter} />;
}
