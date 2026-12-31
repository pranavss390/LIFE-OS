"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Lock } from "lucide-react";
import { usePro } from "@/components/pro/Pro";
import { Mark } from "@/components/ui/Mark";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import type { Chapter } from "@/lib/chapters";
import { DESKS } from "./front/desks";

const OPEN = "sepra-contents";
export const openContents = () => window.dispatchEvent(new Event(OPEN));

/** A chapter's contents page: every section with its latest news, filling the screen above the bar. */
export function Contents({ chapter }: { chapter: Chapter }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen((o) => !o);
    const hide = () => setOpen(false);
    window.addEventListener(OPEN, show);
    window.addEventListener("hashchange", hide);
    return () => {
      window.removeEventListener(OPEN, show);
      window.removeEventListener("hashchange", hide);
    };
  }, []);
  if (!open) return null;
  return createPortal(<Page chapter={chapter} onClose={() => setOpen(false)} />, document.body);
}

const NO_NEWS = () => ({ facts: {} as Record<string, string | undefined> });

function Page({ chapter, onClose }: { chapter: Chapter; onClose: () => void }) {
  const { facts } = (DESKS[chapter.id] ?? NO_NEWS)();
  const { isPro, status } = usePro();
  const box = useDialogFocus<HTMLDivElement>(true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      root.style.overflow = before;
    };
  }, [onClose]);
  const here = window.location.hash;
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="contents-title" data-lenis-prevent className="contents-page fixed inset-x-0 bottom-[calc(var(--bar-h)+env(safe-area-inset-bottom))] top-0 z-[60] overflow-y-auto overscroll-contain bg-obsidian px-4 pb-6 md:hidden">
      <div className="sticky top-0 -mx-4 flex h-[var(--nav-h)] items-center justify-between border-b border-parchment/20 bg-obsidian px-4">
        <span className="flex items-center gap-2.5 font-blackletter text-[26px] leading-none">
          <Mark className="h-[34px] w-[34px]" /> The Sepra
        </span>
        <button type="button" className="min-h-11 px-1 font-sans text-[15px] font-semibold" onClick={onClose}>
          Close
        </button>
      </div>
      <h2 id="contents-title" className="pb-2 pt-5 font-headline text-[52px] font-normal leading-none">
        {chapter.short}
      </h2>
      <ul className="divide-y divide-parchment/25 border-b border-parchment/25">
        {[...chapter.modules, ...(chapter.id === "settings" ? [] : [{ id: "", label: "", blurb: "", pro: false }])].map((m) =>
          m.id ? (
            <li key={m.id}>
              <a href={`#${chapter.id}-${m.id}`} onClick={onClose} aria-current={here === `#${chapter.id}-${m.id}` ? "page" : undefined} className="block py-4 active:bg-obsidian-700/70">
                <span className="flex items-center gap-2 font-headline text-[29px] leading-none">
                  {m.label}
                  {m.pro && !isPro && status !== "checking" && <Lock size={14} className="text-parchment-muted" aria-label="Pro" />}
                </span>
                <span className="mt-1.5 block text-[18px] leading-snug text-parchment-dim">{facts[m.id] ?? m.blurb}</span>
              </a>
            </li>
          ) : (
            <li key="settings">
              <a href="#settings" onClick={onClose} className="block py-4 font-sans text-[15px] font-semibold active:bg-obsidian-700/70">
                Settings
              </a>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
