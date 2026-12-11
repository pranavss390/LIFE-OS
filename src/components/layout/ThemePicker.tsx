"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Lock, Palette, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { DEFAULT_THEME, THEMES, themeVars, type Theme } from "@/lib/themes";
import { FREE_THEMES } from "@/lib/pro";
import { usePro } from "@/components/pro/Pro";
import { cn } from "@/lib/utils";

function applyTheme(t: Theme, animate: boolean) {
  const root = document.documentElement;
  if (animate) {
    root.classList.add("theme-transition");
    window.setTimeout(() => root.classList.remove("theme-transition"), 650);
  }
  let el = document.getElementById("lifeos-theme") as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = "lifeos-theme";
    document.head.appendChild(el);
  }
  el.textContent = `:root{${themeVars(t)}}`;
  root.dataset.lifeosTheme = t.id;
}

/** A miniature of the app drawn in the theme's own colours. */
function ThemePreview({ t }: { t: Theme }) {
  const c = t.colors;
  return (
    <svg viewBox="0 0 220 124" className="block w-full" aria-hidden>
      <defs>
        <radialGradient id={`g-${t.id}`} cx="85%" cy="0%" r="90%">
          <stop offset="0" stopColor={c["racing-700"]} stopOpacity="0.55" />
          <stop offset="1" stopColor={c["obsidian-900"]} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`h-${t.id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={c["oxblood-700"]} />
          <stop offset="1" stopColor={c["obsidian-900"]} />
        </linearGradient>
      </defs>
      <rect width="220" height="124" fill={c["obsidian-900"]} />
      <rect width="220" height="124" fill={`url(#g-${t.id})`} />
      {/* top bar */}
      <rect width="220" height="16" fill={c["obsidian-950"]} />
      <circle cx="10" cy="8" r="4.5" fill={c["oxblood-700"]} stroke={c.gold} strokeWidth="0.8" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={60 + i * 30} y="5.5" width="24" height="5" rx="2.5" fill={i === 0 ? c.gold : c["parchment-muted"]} opacity={i === 0 ? 1 : 0.35} />
      ))}
      {/* hero */}
      <rect x="8" y="22" width="204" height="40" rx="5" fill={`url(#h-${t.id})`} opacity="0.85" />
      <circle cx="186" cy="36" r="8" fill={c["gold-light"]} opacity="0.85" />
      <path d="M8 62 L40 44 L70 54 L104 38 L140 52 L170 42 L212 58 L212 62 Z" fill={c["racing-900"]} />
      <rect x="16" y="30" width="62" height="6" rx="1.5" fill={c.parchment} />
      <rect x="16" y="40" width="44" height="3" rx="1.5" fill={c["parchment-dim"]} opacity="0.7" />
      {/* panels */}
      <rect x="8" y="68" width="124" height="48" rx="5" fill={c["obsidian-800"]} stroke={c.gold} strokeOpacity="0.3" strokeWidth="0.7" />
      <rect x="16" y="76" width="36" height="4" rx="1" fill={c.gold} />
      <rect x="16" y="86" width="100" height="3" rx="1.5" fill={c["obsidian-600"]} />
      <rect x="16" y="86" width="62" height="3" rx="1.5" fill={c.gold} />
      <rect x="16" y="95" width="80" height="3" rx="1.5" fill={c["parchment-muted"]} opacity="0.5" />
      <rect x="16" y="103" width="64" height="3" rx="1.5" fill={c["parchment-muted"]} opacity="0.5" />
      <rect x="138" y="68" width="74" height="48" rx="5" fill={c["racing-deep"]} stroke={c["racing-500"]} strokeOpacity="0.6" strokeWidth="0.7" />
      <circle cx="175" cy="92" r="14" fill="none" stroke={c["obsidian-600"]} strokeWidth="2.5" />
      <path d="M175 78 A14 14 0 0 1 188 97" fill="none" stroke={c.gold} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function ThemeButton() {
  const [themeId, setThemeId, { hydrated }] = useLocalStorage<string>("theme", DEFAULT_THEME.id);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { isPro, status, openDialog } = usePro();
  useEffect(() => setMounted(true), []);
  const locked = (id: string) => !isPro && !FREE_THEMES.includes(id);

  // A pass that has ended returns the rooms to the house colours.
  useEffect(() => {
    if (status !== "checking" && hydrated && locked(themeId)) setThemeId(DEFAULT_THEME.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, hydrated, themeId]);

  useEffect(() => {
    if (!hydrated) return;
    const t = THEMES.find((x) => x.id === themeId) ?? DEFAULT_THEME;
    const current = document.documentElement.dataset.lifeosTheme;
    applyTheme(t, current !== undefined && current !== t.id);
  }, [themeId, hydrated]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const active = THEMES.find((x) => x.id === themeId) ?? DEFAULT_THEME;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="group flex items-center gap-2 rounded-full border border-gold/25 bg-obsidian-950/50 py-1 pl-1 pr-3 text-xs text-parchment-dim transition hover:border-gold/60 hover:text-parchment"
        aria-label="Choose theme"
      >
        <span className="flex -space-x-1.5">
          {(["oxblood-700", "racing-700", "gold"] as const).map((k) => (
            <span key={k} className="h-5 w-5 rounded-full border border-obsidian-950" style={{ background: active.colors[k] }} />
          ))}
        </span>
        <Palette size={13} className="text-gold transition group-hover:rotate-12" />
        <span className="hidden sm:inline">{active.name}</span>
      </button>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-0 backdrop-blur-md sm:items-center sm:p-6"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setOpen(false)}
              >
                <motion.div
                  role="dialog"
                  aria-label="Themes"
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, y: 30, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 30, scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 260, damping: 30 }}
                  className="glass max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-b-none p-5 sm:rounded-2xl sm:p-7"
                >
                  <div className="mb-5 flex items-start justify-between gap-4">
                    <div>
                      <p className="eyebrow mb-1">Atelier</p>
                      <h2 className="font-display text-3xl">Choose your rooms</h2>
                      <p className="mt-1 font-serif italic text-parchment-dim">Every panel, chart and painting takes on the palette you pick.</p>
                    </div>
                    <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">
                      <X size={18} />
                    </button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {THEMES.map((t, i) => {
                      const selected = t.id === themeId;
                      return (
                        <motion.button
                          key={t.id}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.05 * i }}
                          whileHover={{ y: -3 }}
                          onClick={() => {
                            if (locked(t.id)) {
                              setOpen(false);
                              openDialog();
                            } else setThemeId(t.id);
                          }}
                          className={cn(
                            "relative overflow-hidden rounded-xl border text-left transition",
                            selected ? "border-gold shadow-glow" : "border-gold/15 hover:border-gold/40",
                          )}
                        >
                          <ThemePreview t={t} />
                          <div className="p-3.5" style={{ background: t.colors["obsidian-950"] }}>
                            <div className="flex items-center justify-between">
                              <p className="font-display text-lg" style={{ color: t.colors.parchment }}>
                                {t.name}
                              </p>
                              <div className="flex gap-1">
                                {(["obsidian-800", "oxblood-700", "racing-700", "gold", "parchment"] as const).map((k) => (
                                  <span key={k} className="h-3.5 w-3.5 rounded-full border border-white/10" style={{ background: t.colors[k] }} />
                                ))}
                              </div>
                            </div>
                            <p className="text-xs" style={{ color: t.colors.gold }}>
                              {t.tagline}
                            </p>
                            <p className="mt-1.5 font-serif text-sm italic" style={{ color: t.colors["parchment-dim"] }}>
                              {t.motif}
                            </p>
                          </div>
                          {locked(t.id) && (
                            <span className="absolute bottom-[45%] right-2.5 flex items-center gap-1 rounded-full border border-gold/30 bg-obsidian-950/90 px-2 py-1 text-[10px] font-medium text-gold-light">
                              <Lock size={11} /> Pro
                            </span>
                          )}
                          <AnimatePresence>
                            {selected && (
                              <motion.span
                                initial={{ scale: 0, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0, opacity: 0 }}
                                className="absolute right-2.5 top-6 flex h-7 w-7 items-center justify-center rounded-full bg-gold text-obsidian"
                              >
                                <Check size={15} strokeWidth={3} />
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
