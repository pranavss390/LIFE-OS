"use client";

import { motion } from "framer-motion";
import { CHAPTERS, type Chapter } from "@/lib/chapters";
import { cn } from "@/lib/utils";
import { useNow } from "@/hooks/useNow";
import { ThemeButton } from "./ThemePicker";
import { DataVault } from "./DataVault";
import { SyncButton } from "@/components/sync/Sync";
import { ProBadge, usePro } from "@/components/pro/Pro";
import { AccountButton } from "@/components/auth/Auth";
import { Lock } from "lucide-react";

function Crest() {
  return (
    <a href="#command" className="flex shrink-0 items-baseline gap-1.5 pr-2" aria-label="Sepra OS home">
      <span className="font-display text-[22px] leading-none tracking-[-0.02em] text-parchment">Sepra</span>
      <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-gold">OS</span>
    </a>
  );
}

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
              "relative flex shrink-0 items-baseline gap-1.5 px-3 py-3.5 text-sm transition-colors duration-150 md:py-[18px]",
              on ? "text-parchment" : "text-parchment-muted hover:text-parchment",
            )}
          >
            <span className={cn("font-mono text-[10px]", on ? "text-gold" : "text-parchment-muted/60")}>{c.numeral}</span>
            <span className="font-medium">{c.short}</span>
            {on && (
              <motion.span
                layoutId={`chapter-bar-${id}`}
                className="absolute inset-x-3 bottom-0 h-[2px] bg-gold"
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
    <span className="hidden items-baseline gap-2 font-mono text-xs tabular text-parchment-muted lg:flex" suppressHydrationWarning>
      <span>{now ? now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : " "}</span>
      <span className="text-parchment">{now ? now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : " "}</span>
    </span>
  );
}

export function TopNav({ active }: { active: Chapter }) {
  return (
    <header className="sticky top-0 z-50 border-b border-parchment/10 bg-obsidian-950">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5 sm:px-6 md:py-0 lg:px-8">
        <Crest />
        <div className="hidden min-w-0 flex-1 md:flex">
          <ChapterTabs active={active} id="wide" />
        </div>
        <div className="ml-auto flex items-center gap-3 md:ml-0">
          <Clock />
          <ProBadge />
          <SyncButton />
          <DataVault />
          <AccountButton />
          <ThemeButton />
        </div>
      </div>
      <div className="border-t border-parchment/[0.06] px-1 md:hidden">
        <ChapterTabs active={active} id="narrow" />
      </div>
    </header>
  );
}

export function ModuleTabs({ chapter, activeId }: { chapter: Chapter; activeId: string }) {
  const { isPro, status } = usePro();
  return (
    <div className="sticky top-[97px] z-40 -mx-4 mb-8 border-b border-parchment/10 bg-obsidian px-4 sm:-mx-6 sm:px-6 md:top-[57px] lg:-mx-8 lg:px-8">
      <nav className="no-scrollbar fade-x -mb-px flex overflow-x-auto" aria-label={`${chapter.short} sections`}>
        {chapter.modules.map((m) => {
          const on = m.id === activeId;
          const Icon = m.icon;
          return (
            <a
              key={m.id}
              href={`#${chapter.id}-${m.id}`}
              aria-current={on ? "page" : undefined}
              className={cn(
                "group relative flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm transition-colors duration-150 first:pl-0",
                on ? "border-gold text-parchment" : "border-transparent text-parchment-muted hover:text-parchment",
              )}
            >
              <Icon size={14} strokeWidth={1.75} className={on ? "text-gold" : "opacity-70"} />
              <span>{m.label}</span>
              {m.pro && !isPro && status !== "checking" && <Lock size={11} className="text-parchment-muted/70" aria-label="Pro" />}
            </a>
          );
        })}
      </nav>
    </div>
  );
}
