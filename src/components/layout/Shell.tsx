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
      <main className="relative z-10 mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={chapter.id}
            initial={{ opacity: 0, y: 18, filter: "blur(10px)" }}
            // clear the filter afterwards so the subtree isn't kept on a blur layer
            animate={{ opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } }}
            exit={{ opacity: 0, y: -12, filter: "blur(10px)" }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            {chapter.workspace ? (
              <>
                <header className="mb-5 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="eyebrow mb-1">
                      Chapter {chapter.numeral} · {chapter.scene}
                    </p>
                    <h1 className="font-display text-4xl md:text-5xl">{chapter.title}</h1>
                  </div>
                  <p className="hidden max-w-sm text-right font-serif text-base italic text-parchment-dim md:block">
                    “{chapter.quotes[0].text}” <span className="not-italic text-parchment-muted">· {chapter.quotes[0].author}</span>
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
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10, transition: { duration: 0.2 } }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-3 font-display text-3xl">
                      {mod.label}
                      {mod.pro && <span className="chip border-gold/40 font-sans text-gold">Pro</span>}
                    </h2>
                    <p className="mt-1 font-serif text-lg italic text-parchment-dim">{mod.blurb}</p>
                  </div>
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
      <footer className="relative z-10 border-t border-gold/10 py-8 text-center">
        <p className="font-display italic text-gold/70">Vita bene ordinata</p>
        <p className="mt-1 text-[11px] text-parchment-muted">Private by design: everything you enter stays on this device. Back it up from the drive icon at the top.</p>
      </footer>
    </>
  );
}
