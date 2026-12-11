"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { QuoteRotator } from "@/components/ui/QuoteRotator";
import type { Chapter } from "@/lib/chapters";

/** Chapter banner: a painting that drifts and fades away as you scroll past it. */
export function Hero({ chapter }: { chapter: Chapter }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const artY = useTransform(scrollYProgress, [0, 1], [0, 90]);
  const artScale = useTransform(scrollYProgress, [0, 1], [1, 1.1]);
  const fade = useTransform(scrollYProgress, [0, 0.85], [1, 0]);
  const textY = useTransform(scrollYProgress, [0, 1], [0, -40]);
  const Art = chapter.Art;

  return (
    <motion.section ref={ref} style={{ opacity: fade }} className="relative mb-6 overflow-hidden rounded-3xl border border-gold/15 shadow-glass">
      <motion.div
        style={{ y: artY, scale: artScale }}
        initial={{ opacity: 0, scale: 1.06 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2, ease: "easeOut" }}
        className="absolute inset-0"
      >
        <Art />
      </motion.div>
      {/* legibility veil + bottom fade into the page */}
      <div className="absolute inset-0 bg-gradient-to-r from-obsidian-950/95 via-obsidian-950/70 to-transparent md:via-obsidian-950/45" />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-obsidian-900/80 to-transparent" />

      <motion.div style={{ y: textY }} className="relative flex min-h-[340px] flex-col justify-end p-6 md:min-h-[380px] md:p-10">
        <motion.p initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }} className="eyebrow mb-2">
          Chapter {chapter.numeral} · {chapter.scene}
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl font-display text-4xl font-medium leading-[1.05] tracking-tight md:text-6xl"
        >
          {chapter.title}
        </motion.h1>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6, duration: 0.8 }} className="mt-5 max-w-xl">
          <QuoteRotator quotes={chapter.quotes} />
        </motion.div>
      </motion.div>
    </motion.section>
  );
}
