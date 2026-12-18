"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import type { QuoteT } from "@/lib/quotes";
import { cn } from "@/lib/utils";

/** Quotes that dissolve into one another every few seconds; pauses on hover. */
export function QuoteRotator({ quotes, interval = 9000, className }: { quotes: QuoteT[]; interval?: number; className?: string }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => setI(0), [quotes]);
  useEffect(() => {
    if (paused || quotes.length < 2) return;
    const id = setInterval(() => setI((n) => (n + 1) % quotes.length), interval);
    return () => clearInterval(id);
  }, [paused, quotes, interval]);
  const q = quotes[i % quotes.length];
  const go = (d: number) => setI((n) => (n + d + quotes.length) % quotes.length);

  return (
    <div className={cn("group", className)} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="relative min-h-[64px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.figure
            key={i}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            <blockquote className="font-display text-[21px] italic leading-snug text-parchment-dim md:text-[24px]">“{q.text}”</blockquote>
            <figcaption className="mt-2 font-sans text-[13px] font-semibold text-parchment">
              {q.author}
              {q.source && <span className="font-normal italic text-parchment-muted"> · {q.source}</span>}
            </figcaption>
          </motion.figure>
        </AnimatePresence>
      </div>
      {quotes.length > 1 && (
        <div className="mt-2 flex items-center gap-1 font-sans text-[13px] font-semibold tabular text-parchment-muted">
          <button className="icon-btn h-7 w-7 -ml-2" onClick={() => go(-1)} aria-label="Previous quote">
            <ChevronLeft size={14} />
          </button>
          <span aria-live="polite">
            {String(i + 1).padStart(2, "0")} / {String(quotes.length).padStart(2, "0")}
          </span>
          <button className="icon-btn h-7 w-7" onClick={() => go(1)} aria-label="Next quote">
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
