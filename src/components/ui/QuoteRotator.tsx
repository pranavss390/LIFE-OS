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
      <div className="relative min-h-[88px]">
        <AnimatePresence mode="wait">
          <motion.figure
            key={i}
            initial={{ opacity: 0, y: 8, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -8, filter: "blur(6px)" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <blockquote className="font-serif text-xl italic leading-snug text-parchment md:text-2xl">
              <span className="mr-1 font-display text-3xl leading-none text-gold/70">“</span>
              {q.text}
            </blockquote>
            <figcaption className="mt-2 text-[11px] uppercase tracking-[0.25em] text-gold/90">
              — {q.author}
              {q.source && <span className="normal-case tracking-normal text-parchment-muted"> · {q.source}</span>}
            </figcaption>
          </motion.figure>
        </AnimatePresence>
      </div>
      {quotes.length > 1 && (
        <div className="mt-3 flex items-center gap-2">
          <button className="icon-btn h-7 w-7" onClick={() => go(-1)} aria-label="Previous quote">
            <ChevronLeft size={14} />
          </button>
          <div className="flex gap-1.5">
            {quotes.map((_, n) => (
              <button
                key={n}
                onClick={() => setI(n)}
                aria-label={`Quote ${n + 1}`}
                className={cn("h-1.5 rounded-full transition-all", n === i ? "w-6 bg-gold" : "w-1.5 bg-parchment-muted/40 hover:bg-parchment-muted")}
              />
            ))}
          </div>
          <button className="icon-btn h-7 w-7" onClick={() => go(1)} aria-label="Next quote">
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
