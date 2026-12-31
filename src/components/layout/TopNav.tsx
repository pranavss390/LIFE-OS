"use client";

import { motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { CHAPTERS, type Chapter } from "@/lib/chapters";
import { parseKey } from "@/lib/plan";
import { cn, dayKey } from "@/lib/utils";
import { useNow } from "@/hooks/useNow";
import { BottomBar } from "./BottomBar";
import { openContents } from "./Contents";
import { AccountMenu } from "./AccountMenu";
import { useTermLine } from "./front/desks";
import { useLate } from "./front/useLate";
import { Mark } from "@/components/ui/Mark";
import { JotButton } from "@/components/notes/Jot";
import { usePro } from "@/components/pro/Pro";
import { ChevronUp, Lock } from "lucide-react";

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
              on ? "text-parchment" : "text-parchment-dim hover:text-parchment",
            )}
          >
            {c.short}
            {on && (
              <motion.span
                layoutId={`chapter-bar-${id}`}
                className="absolute inset-x-3 bottom-2 h-[2px] bg-parchment md:bottom-3"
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
  const late = useLate(now);
  // after midnight the late edition is still last night's paper
  const dated = now && late && late.day < dayKey(now) ? parseKey(late.day) : now;
  const term = useTermLine(now ? dayKey(now) : "");
  return (
    <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8" suppressHydrationWarning>
      <div ref={plate} className="flex origin-top items-center justify-between gap-4 py-2.5 font-sans text-[14px] font-medium md:grid md:grid-cols-[1fr_auto_1fr] md:py-3">
        <span>{dated ? dated.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) : "\u00a0"}</span>
        <a href="#command" className="hidden font-blackletter text-[62px] font-normal leading-none text-parchment md:block lg:text-[74px]">
          The Sepra
        </a>
        <span className="text-right">
          {late && active.id === "command" ? (
            "Late edition"
          ) : term && (
            <>
              {term.name && <span className="max-w-[24ch] truncate max-md:inline-block max-md:align-bottom">{term.name}</span>}
              <span className={cn("whitespace-nowrap text-parchment-dim", term.name && "before:content-[',_']")}>{term.name ? "week" : "Week"} {term.week}</span>
            </>
          )}
        </span>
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
          <a href="#command" aria-label="Sepra home" className="group/logo flex shrink-0 items-center md:mr-2">
            <Mark className="h-[34px] w-[34px] transition-colors duration-150 group-hover/logo:bg-gold" />
            <span className="ml-2.5 whitespace-nowrap font-blackletter text-[26px] leading-none md:ml-0 md:w-[calc(var(--logo,0)*82px)] md:overflow-hidden md:pl-[calc(var(--logo,0)*10px)] md:opacity-[var(--logo,0)] md:group-data-[logo=off]:invisible">
              <span className="md:hidden">The </span>Sepra
            </span>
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
    <div className="sticky top-[var(--nav-h)] z-40 -mx-4 mb-9 border-b border-parchment/25 bg-obsidian px-4 max-md:flex sm:-mx-6 sm:px-6 md:mx-0 md:px-0">
      <nav ref={row} className="min-w-0 flex-1 no-scrollbar fade-x relative flex gap-1 overflow-x-auto" aria-label={`${chapter.short} sections`}>
        {chapter.modules.map((m) => {
          const on = m.id === activeId;
          return (
            <a
              key={m.id}
              href={`#${chapter.id}-${m.id}`}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative flex shrink-0 items-center gap-1.5 px-3 py-3.5 font-sans text-[15px] font-semibold transition-colors duration-200 first:pl-0 first:[&>span:last-child]:left-0",
                on ? "text-parchment" : "text-parchment-dim hover:text-parchment",
              )}
            >
              {m.label}
              {m.pro && !isPro && status !== "checking" && <Lock size={11} className="text-parchment-muted" aria-label="Pro" />}
              {on && (
                <motion.span
                  layoutId={`module-bar-${chapter.id}`}
                  className="absolute inset-x-3 -bottom-px h-[3px] bg-parchment"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
            </a>
          );
        })}
      </nav>
      {/* on a phone the row runs off the screen, so the whole list is one tap away */}
      {chapter.modules.length > 3 && (
        <button type="button" onClick={openContents} aria-haspopup="dialog" className="flex shrink-0 items-center gap-1 pl-4 font-sans text-[15px] font-semibold md:hidden">
          All <ChevronUp size={14} aria-hidden />
        </button>
      )}
    </div>
  );
}
