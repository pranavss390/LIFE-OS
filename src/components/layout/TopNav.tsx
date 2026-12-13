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
    <a href="#command" className="flex shrink-0 items-center gap-2.5">
      <span className="relative flex h-9 w-9 items-center justify-center rounded-full border border-gold/50 bg-gradient-to-br from-oxblood-700/70 to-racing-900/90 shadow-glow">
        <span className="font-display text-base italic text-gold-light">S</span>
        <span className="absolute inset-[3px] rounded-full border border-gold/20" />
      </span>
      <span className="hidden leading-tight sm:block">
        <span className="block font-display text-lg text-parchment">Sepra OS</span>
        <span className="block font-serif text-[11px] italic text-parchment-muted">Vita bene ordinata</span>
      </span>
    </a>
  );
}

function ChapterTabs({ active, id }: { active: Chapter; id: string }) {
  return (
    <nav className="no-scrollbar fade-x flex gap-1 overflow-x-auto px-1" aria-label="Chapters">
      {CHAPTERS.map((c) => {
        const on = c.id === active.id;
        const Icon = c.icon;
        return (
          <a
            key={c.id}
            href={`#${c.id}`}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-sm transition-colors",
              on ? "text-obsidian" : "text-parchment-dim hover:text-parchment",
            )}
          >
            {on && (
              <motion.span
                layoutId={`chapter-pill-${id}`}
                className="absolute inset-0 rounded-full bg-gradient-to-b from-gold-light to-gold shadow-glow"
                transition={{ type: "spring", stiffness: 380, damping: 32 }}
              />
            )}
            <Icon size={15} strokeWidth={1.8} className="relative" />
            <span className="relative font-medium">{c.short}</span>
            <span className={cn("relative font-display text-[11px] italic", on ? "text-obsidian/60" : "text-gold/50")}>{c.numeral}</span>
          </a>
        );
      })}
    </nav>
  );
}

function Clock() {
  const now = useNow(15_000);
  return (
    <span className="hidden text-right leading-tight lg:block" suppressHydrationWarning>
      <span className="block font-display text-lg tabular text-gold-light">
        {now ? now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : " "}
      </span>
      <span className="block text-[10px] uppercase tracking-[0.2em] text-parchment-muted">
        {now ? now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : " "}
      </span>
    </span>
  );
}

export function TopNav({ active }: { active: Chapter }) {
  return (
    <header className="sticky top-0 z-50 border-b border-gold/10 bg-obsidian-950/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <Crest />
        <div className="hidden min-w-0 flex-1 justify-center md:flex">
          <ChapterTabs active={active} id="wide" />
        </div>
        <div className="ml-auto flex items-center gap-4 md:ml-0">
          <Clock />
          <ProBadge />
          <SyncButton />
          <DataVault />
          <AccountButton />
          <ThemeButton />
        </div>
      </div>
      <div className="border-t border-gold/5 px-2 py-1.5 md:hidden">
        <ChapterTabs active={active} id="narrow" />
      </div>
    </header>
  );
}

export function ModuleTabs({ chapter, activeId }: { chapter: Chapter; activeId: string }) {
  const { isPro, status } = usePro();
  return (
    <div className="sticky top-[104px] z-40 -mx-4 mb-6 border-y border-gold/10 bg-obsidian-900/80 px-4 py-2 backdrop-blur-xl sm:-mx-6 sm:px-6 md:top-[61px] md:mx-0 md:rounded-2xl md:border md:px-2">
      <nav className="no-scrollbar fade-x flex gap-1 overflow-x-auto" aria-label={`${chapter.short} sections`}>
        {chapter.modules.map((m) => {
          const on = m.id === activeId;
          const Icon = m.icon;
          return (
            <a
              key={m.id}
              href={`#${chapter.id}-${m.id}`}
              aria-current={on ? "page" : undefined}
              className={cn(
                "group relative flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm transition-colors",
                on ? "text-parchment" : "text-parchment-muted hover:text-parchment",
              )}
            >
              {on && (
                <motion.span
                  layoutId={`module-pill-${chapter.id}`}
                  className="absolute inset-0 rounded-xl border border-gold/35 bg-gradient-to-b from-racing-700/60 to-racing-900/40"
                  transition={{ type: "spring", stiffness: 380, damping: 34 }}
                />
              )}
              <Icon size={15} strokeWidth={1.7} className={cn("relative", on ? "text-gold" : "group-hover:text-gold/80")} />
              <span className="relative">{m.label}</span>
              {m.pro && !isPro && status !== "checking" && <Lock size={11} className="relative text-gold/60" aria-label="Pro" />}
            </a>
          );
        })}
      </nav>
    </div>
  );
}
