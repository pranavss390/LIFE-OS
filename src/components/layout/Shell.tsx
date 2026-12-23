"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Settings2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { parseHash, useHashRoute } from "@/hooks/useHashRoute";
import { FrontPage } from "./FrontPage";
import { SmoothScroll } from "./SmoothScroll";
import { Rise } from "@/components/ui/Rise";
import { QUOTES } from "@/lib/quotes";
import { ModuleTabs, TopNav } from "./TopNav";
import { LockedModule, ProProvider, usePro } from "@/components/pro/Pro";
import { Mint } from "@/components/pro/Mint";
import { Members } from "@/components/pro/Members";
import { Assistant } from "@/components/ai/Assistant";
import { SyncProvider } from "@/components/sync/Sync";
import { RoomCallProvider } from "@/components/studies/RoomCall";
import { ReminderDaemon } from "@/components/command/reminderCore";
import { AuthGate, AuthProvider, PENDING_REDEEM, useAuth } from "@/components/auth/Auth";
import { catchSync } from "@/lib/digicampus";
import { CLOUD } from "@/lib/supabase";
import { installTracking } from "@/lib/sync";

export function Shell() {
  // Opened by the DigiCampus bookmarklet: keep the numbers, drop them from the address bar.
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
              <SmoothScroll />
              <MotionConfig reducedMotion="user">
                <ShellInner />
              </MotionConfig>
              <Assistant />
            </RoomCallProvider>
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
  const Module = mod.Component;

  // Every route change scrolls; the first one is the page load, already at the top.
  const loaded = useRef(false);
  useEffect(() => {
    if (!hash) return;
    reveal(hash, !loaded.current);
    loaded.current = true;
  }, [hash]);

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
    const title = isMint ? "The Mint · Sepra OS" : chapter.workspace ? `${chapter.title} · Sepra OS` : `${mod.label} · ${chapter.short} · Sepra OS`;
    document.title = title;
    // On a first load Next writes the page's plain title after this has run, so put the section's back.
    const watch = new MutationObserver(() => {
      if (document.title === "Sepra OS") document.title = title;
    });
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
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
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            {chapter.workspace ? (
              <>
                <header className="mb-8 mt-6 grid gap-4 md:grid-cols-12 md:items-end">
                  <div className="md:col-span-8">
                    <p className="eyebrow mb-2">
                      Chapter {chapter.numeral} · {chapter.scene}
                    </p>
                    <Rise key={chapter.id} text={chapter.title} className="font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.03em] md:text-[64px]" />
                  </div>
                  <p className="font-display text-[18px] italic leading-snug text-parchment-dim md:col-span-4 md:border-l md:border-parchment/30 md:pl-6">
                    “{chapter.quotes[0].text}” <span className="whitespace-nowrap font-sans text-[13px] font-semibold not-italic text-parchment">{chapter.quotes[0].author}</span>
                  </p>
                </header>
                {/* a workspace has no tab row, so its settings sit behind a link */}
                <p className="-mt-4 mb-4 flex justify-end">
                  {mod.settings ? (
                    <a href={`#${chapter.id}`} className="font-sans text-[13px] font-semibold underline-offset-4 hover:underline">
                      Back to the {chapter.modules[0].label.toLowerCase()}
                    </a>
                  ) : (
                    <a href={`#${chapter.id}-settings`} className="flex items-center gap-1.5 font-sans text-[13px] font-semibold text-parchment-dim underline-offset-4 hover:text-parchment hover:underline">
                      <Settings2 size={13} aria-hidden /> {chapter.short} settings
                    </a>
                  )}
                </p>
                <Module />
              </>
            ) : (
              <>
            <FrontPage chapter={chapter} />
            <div id="module-anchor" data-chapter={chapter.id} className="scroll-mt-[calc(var(--nav-h)+8px)]" />
            {/* min height: while sections swap the page must stay tall enough to scroll the tabs to the top */}
            <div className="min-h-[100svh]">
            <ModuleTabs chapter={chapter} activeId={mod.id} />
            <AnimatePresence mode="wait">
              <motion.div
                key={mod.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="mb-8 max-w-3xl">
                  <h2 className="flex items-center gap-3 font-display text-[40px] font-extrabold leading-none tracking-[-0.025em] md:text-[48px]">
                    {mod.label}
                    {mod.pro && <span className="chip border-gold text-gold">Pro</span>}
                  </h2>
                  <p className="mt-2 font-display text-[20px] italic leading-snug text-parchment-dim">{mod.blurb}</p>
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
                    “{q.text}” <span className="font-sans text-[13px] font-semibold not-italic text-gold">{q.author}</span>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-1 px-4 py-8 text-center sm:px-6 lg:px-8">
          <p className="font-blackletter text-4xl">The Sepra</p>
          <p className="font-sans text-[13px] font-semibold text-parchment-dim">Printed on this device only. Back it up from the account menu at the top.</p>
          <p className="mt-3 font-sans text-[13px] text-parchment-muted">
            <a href="/about" className="-my-2 inline-block px-1 py-2 hover:text-parchment">About</a>
            <span aria-hidden> · </span>
            <a href="/founder" className="-my-2 inline-block px-1 py-2 hover:text-parchment">Founder</a>
          </p>
        </div>
      </footer>
    </>
  );
}

/**
 * A section link (#command-schedule) opens below the chapter's front page, so bring its tabs
 * into view; a chapter link (#studies) goes to the top. A new chapter fades in after the old
 * one leaves, so wait for its tabs to mount.
 */
function reveal(hash: string, onLoad: boolean) {
  const { chapter } = parseHash(hash);
  if (chapter.workspace || !hash.startsWith(`#${chapter.id}-`)) {
    if (!onLoad) window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  const until = performance.now() + 2000;
  const seek = () => {
    const tabs = document.querySelector<HTMLElement>(`#module-anchor[data-chapter="${chapter.id}"]`);
    if (tabs) tabs.scrollIntoView({ behavior: "smooth" });
    else if (performance.now() < until) requestAnimationFrame(seek);
  };
  seek();
}
