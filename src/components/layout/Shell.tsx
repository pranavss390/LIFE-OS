"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { useHashRoute } from "@/hooks/useHashRoute";
import { Hero } from "./Hero";
import { ModuleTabs, TopNav } from "./TopNav";
import { LockedModule, ProProvider, usePro } from "@/components/pro/Pro";
import { Mint } from "@/components/pro/Mint";
import { Members } from "@/components/pro/Members";
import { Assistant } from "@/components/ai/Assistant";
import { SyncProvider } from "@/components/sync/Sync";
import { ReminderDaemon } from "@/components/command/reminderCore";
import { AuthGate, AuthProvider, PENDING_REDEEM, useAuth } from "@/components/auth/Auth";

export function Shell() {
  return (
    <AuthProvider>
      <AuthGate>
        <ProProvider>
          <SyncProvider>
            <ReminderDaemon />
            <ShellInner />
            <Assistant />
          </SyncProvider>
        </ProProvider>
      </AuthGate>
    </AuthProvider>
  );
}

function ShellInner() {
  const { chapter, mod, hash } = useHashRoute();
  const { isPro, status, openDialog } = usePro();
  const isMint = hash === "#mint";
  const { cloud } = useAuth();

  // Unlock links: yourdomain.com/#redeem=LOS1…  → open the Pro dialog and redeem
  useEffect(() => {
    if (!hash.startsWith("#redeem=")) return;
    const code = decodeURIComponent(hash.slice(8));
    history.replaceState(null, "", window.location.pathname + window.location.search + "#command");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    try {
      localStorage.removeItem(PENDING_REDEEM);
    } catch {}
    openDialog(code);
  }, [hash, openDialog]);

  // An unlock link opened while signed out: redeem it once the visitor is in.
  useEffect(() => {
    if (!cloud || status === "checking" || window.location.hash.startsWith("#redeem=")) return;
    let pending = "";
    try {
      pending = localStorage.getItem(PENDING_REDEEM) || "";
      localStorage.removeItem(PENDING_REDEEM);
    } catch {}
    if (pending) openDialog(pending);
  }, [cloud, status, openDialog]);
  const first = useRef(true);
  const Module = mod.Component;

  // New chapter: back to the top. New section: bring its tabs into view.
  useEffect(() => {
    if (first.current) return;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [chapter.id]);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const tabs = document.getElementById("module-anchor");
    if (tabs && tabs.getBoundingClientRect().top < 0) tabs.scrollIntoView({ behavior: "smooth" });
  }, [mod.id]);

  useEffect(() => {
    document.title = isMint ? "The Mint · Sepra OS" : chapter.workspace ? `${chapter.title} · Sepra OS` : `${mod.label} · ${chapter.short} · Sepra OS`;
  }, [mod, chapter, isMint]);

  if (isMint)
    return (
      <>
        <TopNav active={chapter} />
        <main className="relative z-10 mx-auto max-w-7xl px-4 pb-24 pt-10 sm:px-6 lg:px-8">
          {cloud ? <Members /> : <Mint />}
        </main>
      </>
    );

  return (
    <>
      <TopNav active={chapter} />
      <main className="relative z-10 mx-auto max-w-7xl px-4 pb-24 pt-2 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={chapter.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            {chapter.workspace ? (
              <>
                <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-parchment/10 pb-4 pt-2">
                  <div>
                    <p className="eyebrow mb-2 flex items-center gap-2">
                      <span className="text-gold">Ch. {chapter.numeral}</span>
                      <span aria-hidden className="h-px w-6 bg-parchment/20" />
                      <span>{chapter.scene}</span>
                    </p>
                    <h1 className="font-display text-4xl tracking-[-0.025em] md:text-[44px]">{chapter.title}</h1>
                  </div>
                  <p className="hidden max-w-sm text-right font-display text-[15px] italic leading-snug text-parchment-muted md:block">
                    “{chapter.quotes[0].text}” <span className="whitespace-nowrap not-italic">· {chapter.quotes[0].author}</span>
                  </p>
                </header>
                <Module />
              </>
            ) : (
              <>
            <Hero chapter={chapter} />
            <div id="module-anchor" className="scroll-mt-24" />
            <ModuleTabs chapter={chapter} activeId={mod.id} />
            <AnimatePresence mode="wait">
              <motion.div
                key={mod.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
                transition={{ duration: 0.2, ease: "easeOut" }}
              >
                <div className="mb-6 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h2 className="flex items-center gap-2.5 font-display text-[28px] leading-tight tracking-[-0.02em]">
                    {mod.label}
                    {mod.pro && <span className="chip border-gold/50 text-gold">Pro</span>}
                  </h2>
                  <p className="text-sm text-parchment-muted">{mod.blurb}</p>
                </div>
                {mod.pro && status === "checking" ? (
                  <div className="h-[520px]" />
                ) : mod.pro && !isPro ? (
                  <LockedModule mod={mod} />
                ) : (
                  <Module />
                )}
              </motion.div>
            </AnimatePresence>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="relative z-10 border-t border-parchment/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-6 text-xs text-parchment-muted sm:flex-row sm:items-baseline sm:justify-between sm:px-6 lg:px-8">
          <p className="font-display text-sm italic text-parchment-dim">Vita bene ordinata</p>
          <p>Everything you enter stays on this device. Back it up from the drive icon at the top.</p>
        </div>
      </footer>
    </>
  );
}
