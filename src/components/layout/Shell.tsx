"use client";

import { PAGES } from "@/lib/pages";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Settings2 } from "lucide-react";
import { useEffect } from "react";
import { useHashRoute } from "@/hooks/useHashRoute";
import { reveal, usePlace } from "@/hooks/usePlace";
import { FrontPage, SectionHead, WorkspaceHead } from "./FrontPage";
import { SmoothScroll } from "./SmoothScroll";
import { Feedback } from "@/components/ui/Feedback";
import { Guard } from "@/components/ui/Guard";
import { QUOTES } from "@/lib/quotes";
import { ModuleTabs, TopNav } from "./TopNav";
import { LockedModule, ProProvider, usePro } from "@/components/pro/Pro";
import { SyncProvider } from "@/components/sync/Sync";
import { RoomCallProvider } from "@/components/studies/RoomCall";
import { ReminderDaemon } from "@/components/command/reminderCore";
import { AuthGate, AuthProvider, PENDING_REDEEM, useAuth } from "@/components/auth/Auth";
import { PomodoroProvider } from "@/components/studies/PomodoroTimer";
import { lazySection, loadAllSections } from "@/lib/lazySection";
import { registerServiceWorker } from "@/lib/webpush";
import { catchSync } from "@/lib/digicampus";
import { setSectionTitle } from "@/lib/pageTitle";
import { CLOUD } from "@/lib/supabase";
import { watchFaults } from "@/lib/fault";
import { installTracking } from "@/lib/sync";

// Fetched after the page itself, so a front page never waits for them.
const Mint = lazySection(() => import("@/components/pro/Mint"), (m) => m.Mint);
const Members = lazySection(() => import("@/components/pro/Members"), (m) => m.Members);
const Assistant = lazySection(() => import("@/components/ai/Assistant"), (m) => m.Assistant, null);

export function Shell() {
  // Opened by the DigiCampus bookmarklet: keep the numbers, drop them from the address bar.
  useEffect(watchFaults, []);
  useEffect(() => {
    // Before anything is saved, or the DigiCampus numbers would never be marked for upload.
    if (CLOUD) installTracking();
    catchSync();
    window.addEventListener("hashchange", catchSync);
    return () => window.removeEventListener("hashchange", catchSync);
  }, []);
  return (
    <AuthProvider>
      <AuthGate>
        <ProProvider>
          <SyncProvider>
            <RoomCallProvider>
              <ReminderDaemon />
              <Feedback />
              <SmoothScroll />
              <MotionConfig reducedMotion="user">
                <PomodoroProvider>
                  <ShellInner />
                </PomodoroProvider>
              </MotionConfig>
              <Guard fallback={null}>
                <Assistant />
              </Guard>
            </RoomCallProvider>
          </SyncProvider>
        </ProProvider>
      </AuthGate>
    </AuthProvider>
  );
}

function ShellInner() {
  const { chapter, mod, hash, deep } = useHashRoute();
  const { isPro, status, openDialog } = usePro();
  const isMint = hash === "#mint";
  const { cloud, guest } = useAuth();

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
    if (!cloud || guest || status === "checking" || window.location.hash.startsWith("#redeem=")) return;
    let pending = "";
    try {
      pending = localStorage.getItem(PENDING_REDEEM) || "";
      localStorage.removeItem(PENDING_REDEEM);
    } catch {}
    if (pending) openDialog(pending);
  }, [cloud, guest, status, openDialog]);
  const Module = mod.Component;

  // Once this page has settled, fetch the rest, so every section opens at once and works with no connection.
  useEffect(() => {
    const t = setTimeout(() => void loadAllSections().then(registerServiceWorker), 2500);
    return () => clearTimeout(t);
  }, []);

  usePlace(hash);

  // A link to where the address already points fires no hashchange, so reveal it by hand.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href^='#']");
      if (a && a.getAttribute("href") === window.location.hash) reveal(window.location.hash, false);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    setSectionTitle(isMint ? "The Mint · Sepra" : chapter.workspace ? `${chapter.title} · Sepra` : `${mod.label} · ${chapter.short} · Sepra`);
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
        {/* a saved link starts afresh, so Command isn't played out first */}
        <AnimatePresence key={deep ? "deep" : "home"} mode="wait">
          <motion.div
            key={chapter.id}
            data-page={chapter.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.09 } }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            {chapter.id === "settings" ? (
              <div className="min-h-[100svh]">
                <h1 className="mb-4 mt-6 font-headline text-[56px] font-normal leading-none md:mt-10 md:text-[84px]">Settings</h1>
                <ModuleTabs chapter={chapter} activeId={mod.id} />
                <p className="-mt-3 mb-10 max-w-[44em] text-[18px] leading-snug text-parchment-dim md:text-[20px]">{mod.blurb}</p>
                <Guard key={mod.id}>
                  <Module />
                </Guard>
              </div>
            ) : chapter.workspace ? (
              <>
                <Guard fallback={null}>
                  <WorkspaceHead chapter={chapter} />
                </Guard>
                <p className="-mt-4 mb-4 flex justify-end">
                  <a href="#settings-notes" className="tap flex items-center gap-1.5 font-sans text-[13px] font-semibold text-parchment-dim underline-offset-4 hover:text-parchment hover:underline">
                    <Settings2 size={13} aria-hidden /> Notes settings
                  </a>
                </p>
                <Guard>
                  <Module />
                </Guard>
              </>
            ) : (
              <>
            <Guard title="The front page could not open">
              <FrontPage chapter={chapter} />
            </Guard>
            <div id="module-anchor" data-chapter={chapter.id} className="scroll-mt-[calc(var(--nav-h)+8px)]" />
            {/* min height: while sections swap the page must stay tall enough to scroll the tabs to the top */}
            <div className="min-h-[100svh]">
            <ModuleTabs chapter={chapter} activeId={mod.id} />
            <AnimatePresence mode="wait">
              <motion.div
                key={mod.id}
                data-page={`${chapter.id}/${mod.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.09 } }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <Guard fallback={<h2 className="mb-7 font-headline text-[44px] font-normal leading-none md:text-[60px]">{mod.label}</h2>}>
                  <SectionHead chapter={chapter} mod={mod} />
                </Guard>
                {mod.pro && status === "checking" ? (
                  <div className="h-[520px]" />
                ) : mod.pro && !isPro ? (
                  <LockedModule mod={mod} />
                ) : (
                  <Guard>
                    <Module />
                  </Guard>
                )}
              </motion.div>
            </AnimatePresence>
            </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="relative z-10 mt-8">
        <div className="ticker border-y border-parchment py-2.5 font-display text-[17px] italic" style={{ ["--ticker-s" as string]: "120s" }} aria-hidden>
          <div>
            {[0, 1].map((k) => (
              <span key={k} className="flex">
                {Object.values(QUOTES).flat().slice(0, 14).map((q, i) => (
                  <span key={i} className="pr-10">
                    “{q.text}” <span className="font-sans text-[13px] font-semibold not-italic text-parchment-dim">{q.author}</span>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-1 px-4 py-8 text-center sm:px-6 lg:px-8">
          <p className="font-blackletter text-4xl">Sepra</p>
          <p className="font-sans text-[13px] font-semibold text-parchment-dim">Printed on this device only. Back it up from the account menu at the top.</p>
          <p className="mt-3 font-sans text-[13px] text-parchment-muted">
            {PAGES.map(([name, href]) => (
              <a key={href} href={href} className="-my-2 inline-block px-2 py-2 hover:text-parchment">
                {name}
              </a>
            ))}
          </p>
        </div>
      </footer>
    </>
  );
}
