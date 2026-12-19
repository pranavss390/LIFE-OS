"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Lock, Monitor, Moon, Sun, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { applyMode, DEFAULT_THEME, THEMES, themeCss, type Mode, type Theme } from "@/lib/themes";
import { Segmented } from "@/components/ui/Segmented";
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
  el.textContent = themeCss(t);
  root.dataset.lifeosTheme = t.id;
}

/** A folded corner of the paper: day edition on the left, night edition on the right. */
export function ThemePreview({ t }: { t: Theme }) {
  const half = (c: Theme["light"], label: string) => (
    <div className="flex flex-1 flex-col justify-between p-3" style={{ background: c["obsidian-900"], color: c.parchment }}>
      <span className="font-blackletter text-[26px] leading-none">Sepra</span>
      <span className="block h-px w-full" style={{ background: c.parchment }} />
      <span className="font-display text-[15px] font-bold leading-tight">Offer meets acceptance</span>
      <span className="flex items-center justify-between font-sans text-[11px]" style={{ color: c["parchment-muted"] }}>
        {label}
        <span className="h-2 w-6" style={{ background: c.gold }} />
      </span>
    </div>
  );
  return (
    <div className="flex h-36 w-full">
      {half(t.light, "Day")}
      {half(t.dark, "Night")}
    </div>
  );
}

export function ThemeButton() {
  const [themeId, setThemeId, { hydrated }] = useLocalStorage<string>("theme", DEFAULT_THEME.id);
  const [mode, setMode, { hydrated: modeReady }] = useLocalStorage<Mode>("mode", "auto");
  useEffect(() => {
    if (modeReady) applyMode(mode);
  }, [mode, modeReady]);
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
        className="icon-btn w-auto gap-1.5 px-2 font-sans text-[13px] font-semibold"
        aria-label="Edition and light or dark mode"
      >
        {mode === "dark" ? <Moon size={14} /> : mode === "light" ? <Sun size={14} /> : <Monitor size={14} />}
        <span className="hidden sm:inline">{active.name}</span>
      </button>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-6"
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
                      <p className="eyebrow mb-1">Editions</p>
                      <h2 className="font-display text-3xl font-bold">Paper &amp; ink</h2>
                      <p className="mt-1 text-parchment-dim">Each edition has a day and a night printing. Auto follows your device.</p>
                    </div>
                    <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">
                      <X size={18} />
                    </button>
                  </div>
                  <Segmented<Mode>
                    className="mb-5"
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: "auto", label: "Auto" },
                      { value: "light", label: "Day" },
                      { value: "dark", label: "Night" },
                    ]}
                  />
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {THEMES.map((t, i) => {
                      const selected = t.id === themeId;
                      return (
                        <motion.button
                          key={t.id}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.05 * i }}
                          onClick={() => {
                            if (locked(t.id)) {
                              setOpen(false);
                              openDialog();
                            } else setThemeId(t.id);
                          }}
                          className={cn(
                            "relative overflow-hidden border text-left transition-colors",
                            selected ? "border-parchment ring-1 ring-parchment" : "border-parchment/20 hover:border-parchment/60",
                          )}
                        >
                          <ThemePreview t={t} />
                          <div className="border-t border-parchment/20 p-3.5">
                            <p className="font-display text-lg font-bold">{t.name}</p>
                            <p className="font-sans text-xs font-semibold text-gold">{t.tagline}</p>
                            <p className="mt-1 text-sm italic text-parchment-dim">{t.motif}</p>
                          </div>
                          {locked(t.id) && (
                            <span className="absolute right-2.5 top-2.5 flex items-center gap-1 border border-parchment/30 bg-obsidian-950 px-2 py-0.5 font-sans text-[11px] font-semibold text-parchment">
                              <Lock size={11} /> Pro
                            </span>
                          )}
                          <AnimatePresence>
                            {selected && (
                              <motion.span
                                initial={{ scale: 0, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0, opacity: 0 }}
                                className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center bg-gold text-obsidian-950"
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
