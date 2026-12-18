"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { QuoteRotator } from "@/components/ui/QuoteRotator";
import { Rise } from "@/components/ui/Rise";
import { ART_VARS } from "@/lib/themes";
import type { Chapter } from "@/lib/chapters";

/**
 * The chapter's lead story: kicker, a big headline and the running quote as its deck,
 * beside the chapter's painting printed as a press photo. The photo drifts as you scroll.
 */
export function Hero({ chapter }: { chapter: Chapter }) {
  const Art = chapter.Art;
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? ["0%", "0%"] : ["-8%", "8%"]);
  return (
    <section className="mb-8 grid gap-6 pb-2 pt-6 md:grid-cols-12 md:gap-8 md:pt-8">
      <div className="min-w-0 md:col-span-7 md:border-r md:border-parchment/30 md:pr-8">
        <p className="eyebrow mb-3">
          Chapter {chapter.numeral} · {chapter.scene}
        </p>
        <Rise
          key={chapter.id}
          text={chapter.title}
          className="font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.03em] md:text-[76px]"
        />
        <QuoteRotator quotes={chapter.quotes} className="mt-6 max-w-xl" />
      </div>
      <motion.figure
        ref={ref}
        initial={reduce ? false : { clipPath: "inset(0 0 100% 0)" }}
        animate={{ clipPath: "inset(0 0 0% 0)" }}
        transition={{ duration: 1.3, delay: 0.25, ease: [0.76, 0, 0.24, 1] }}
        className="m-0 md:col-span-5"
      >
        <div className="relative aspect-[4/3] overflow-hidden border border-parchment md:aspect-[5/4]">
          <motion.div style={{ y, ...ART_VARS }} className="press-photo absolute -inset-y-[10%] inset-x-0">
            <Art />
          </motion.div>
        </div>
        <figcaption className="mt-2 font-sans text-[13px] font-semibold text-parchment-dim">
          {chapter.scene}. <span className="font-normal italic text-parchment-muted">Illustration for Sepra</span>
        </figcaption>
      </motion.figure>
    </section>
  );
}
