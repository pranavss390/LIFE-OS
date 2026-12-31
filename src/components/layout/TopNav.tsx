"use client";

import { motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { CHAPTERS, type Chapter } from "@/lib/chapters";
import { cn, dayKey } from "@/lib/utils";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import type { Term } from "@/components/command/TermPlanner";
import { useNow } from "@/hooks/useNow";
import { BottomBar } from "./BottomBar";
import { AccountMenu } from "./AccountMenu";
import { JotButton } from "@/components/notes/Jot";
import { usePro } from "@/components/pro/Pro";
import { Lock, Settings2 } from "lucide-react";

function ChapterTabs({ active, id }: { active: Chapter; id: string }) {
  return (
    <nav className="no-scrollbar fade-x flex overflow-x-auto" aria-label="Chapters">
      {CHAPTERS.map((c) => {
        const on = c.id === active.id;
        return (
          <a
            key={c.id}
            href={`#${c.id}`}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative flex shrink-0 items-baseline px-3 py-3 font-sans text-[14px] font-semibold transition-colors duration-200 md:py-4",
              on ? "text-gold" : "text-parchment hover:text-gold",
            )}
          >
            {c.short}
            {on && (
              <motion.span
                layoutId={`chapter-bar-${id}`}
                className="absolute inset-x-3 bottom-2 h-[2px] bg-gold md:bottom-3"
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
              />
            )}
          </a>
        );
      })}
    </nav>
  );
}

function Clock() {
  const now = useNow(15_000);
  return (
    <span className="hidden font-sans text-[14px] font-semibold tabular text-parchment-dim lg:block" suppressHydrationWarning>
      {now ? now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : " "}
    </span>
  );
}

/** The nameplate: blackletter title between the ears, then the dateline. */
function Nameplate({ active, plate }: { active: Chapter; plate: React.RefObject<HTMLDivElement | null> }) {
  const now = useNow(60_000);
  const [term] = useLocalStorage<Term | null>("term", null);
  const today = now ? dayKey(now) : "";
  const inTerm = term && today && today >= term.start && today <= term.end;
  const week = inTerm ? Math.floor((+new Date(today) - +new Date(term.start)) / (7 * 864e5)) + 1 : 0;
  return (
    <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8" suppressHydrationWarning>
      <div ref={plate} className="flex origin-top justify-center pb-3 pt-4 md:pt-5">
        <motion.a
          href="#command"
          className="mx-auto block text-center font-blackletter text-[56px] leading-[0.9] text-parchment sm:text-[84px] lg:text-[112px]"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        >
          The Sepra
        </motion.a>
      </div>
      <div className="flex items-center justify-between gap-3 border-y border-parchment py-1.5 font-sans text-[13px] font-semibold sm:border-b-[3px] sm:border-double">
        <span>{now ? now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : " "}</span>
        <span className="hidden text-parchment-dim sm:block">
          {inTerm ? `Week ${week}${term.name ? ` of ${term.name}` : ""}` : `Chapter ${active.numeral} · ${active.scene}`}
        </span>
        <span className="hidden sm:block">{now ? `Edition of ${now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : " "}</span>
      </div>
    </div>
  );
}

/** As the page scrolls, the big title shrinks away under the bar and the small one takes its place there. */
function useShrinkingPlate(head: React.RefObject<HTMLElement | null>, plate: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let height = 0;
    let shown = -1;
    const draw = () => {
      const h = head.current;
      const p = plate.current;
      if (!h || !p) return;
      const y = Math.max(0, window.scrollY);
      const t = height ? Math.min(1, y / height) : 0;
      if (t === shown) return;
      shown = t;
      const logo = Math.max(0, (t - 0.6) / 0.4);
      p.style.transform = calm.matches || !t ? "" : `translateY(${y * 0.35}px) scale(${1 - t * 0.62})`;
      p.style.opacity = String(1 - logo);
      h.style.setProperty("--logo", logo.toFixed(3));
      h.dataset.logo = logo ? "on" : "off";
    };
    const size = new ResizeObserver(() => {
      height = plate.current?.offsetHeight ?? 0;
      shown = -1;
      draw();
    });
    if (plate.current) size.observe(plate.current);
    window.addEventListener("scroll", draw, { passive: true });
    return () => {
      size.disconnect();
      window.removeEventListener("scroll", draw);
    };
  }, [head, plate]);
}

export function TopNav({ active }: { active: Chapter }) {
  const head = useRef<HTMLElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  useShrinkingPlate(head, plate);
  return (
    <>
      <header ref={head} className="group sticky top-0 z-50 border-b border-parchment/20 bg-obsidian">
        <div className="mx-auto flex h-[calc(var(--nav-h)-1px)] max-w-7xl items-center gap-3 px-4 sm:px-6 md:gap-0 lg:px-8">
          <a
            href="#command"
            aria-label="Sepra home"
            className="shrink-0 whitespace-nowrap font-blackletter text-[26px] leading-none md:w-[calc(var(--logo,0)*84px)] md:overflow-hidden md:opacity-[var(--logo,0)] md:group-data-[logo=off]:invisible"
          >
            Sepra
          </a>
          <div className="hidden min-w-0 flex-1 md:flex">
            <ChapterTabs active={active} id="wide" />
          </div>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <Clock />
            <JotButton />
            <AccountMenu />
          </div>
        </div>
      </header>
      <Nameplate active={active} plate={plate} />
      <BottomBar active={active} />
    </>
  );
}

export function ModuleTabs({ chapter, activeId }: { chapter: Chapter; activeId: string }) {
  const { isPro, status } = usePro();
  const row = useRef<HTMLElement>(null);
  // Where the row is wider than the screen, bring the open section's tab into view
  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [activeId]);
  return (
    <div className="sticky top-[var(--nav-h)] z-40 -mx-4 mb-10 border-b border-t border-parchment bg-obsidian px-4 sm:-mx-6 sm:px-6 md:mx-0 md:px-0">
      <nav ref={row} className="no-scrollbar fade-x relative flex gap-1 overflow-x-auto" aria-label={`${chapter.short} sections`}>
        <span className="hidden shrink-0 self-center pr-4 font-sans text-[13px] font-semibold text-parchment-muted md:block">In this section</span>
        {chapter.modules.map((m) => {
          const on = m.id === activeId;
          return (
            <a
              key={m.id}
              href={`#${chapter.id}-${m.id}`}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative flex shrink-0 items-center gap-1.5 px-3 py-2.5 font-sans text-[15px] font-semibold transition-colors duration-200 first:pl-0 md:first:pl-3",
                // Settings sits last, set apart at the end of the row
                m.settings && "ml-auto border-l border-parchment/30 pl-4",
                on ? "text-gold" : m.settings ? "text-parchment-dim hover:text-gold" : "text-parchment hover:text-gold",
              )}
            >
              {m.settings && <Settings2 size={14} aria-hidden />}
              {m.label}
              {m.pro && !isPro && status !== "checking" && <Lock size={11} className="text-parchment-muted" aria-label="Pro" />}
              {on && (
                <motion.span
                  layoutId={`module-bar-${chapter.id}`}
                  className="absolute inset-x-3 -bottom-px h-[3px] bg-gold first:left-0"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
            </a>
          );
        })}
      </nav>
    </div>
  );
}
