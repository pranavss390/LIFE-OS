"use client";

import { useEffect, useRef } from "react";
import { parseHash } from "./useHashRoute";
import { glideTo, jumpTo } from "@/components/layout/SmoothScroll";

/**
 * Where the page sits after a move. A link goes to its section or the top; Back, Forward and
 * reload return to where the reader was. Every history entry carries an id, and the scroll
 * position is kept against it for as long as the tab is open.
 */
const STORE = "sepra:places";
const KEEP = 60;

type Places = Record<string, number>;

function load(): Places {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) || "{}") as Places;
  } catch {
    return {};
  }
}

const page = (id: string) => document.querySelector<HTMLElement>(`[data-page="${id}"]`);

export function usePlace(hash: string) {
  const places = useRef<Places>({});
  const entry = useRef("");
  const first = useRef<object | null>(null);
  const last = useRef<string | null>(null);
  const stop = useRef<() => void>(() => {});

  useEffect(() => {
    places.current = load();
    const before = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const onScroll = () => {
      if (entry.current) places.current[entry.current] = Math.round(window.scrollY);
    };
    const save = () => {
      try {
        sessionStorage.setItem(STORE, JSON.stringify(Object.fromEntries(Object.entries(places.current).slice(-KEEP))));
      } catch {}
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      stop.current();
      save();
      history.scrollRestoration = before;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", save);
    };
  }, []);

  useEffect(() => {
    // The first render, before the address has been read
    if (hash !== window.location.hash) return;
    const opening = last.current === null;
    const { chapter, mod } = parseHash(hash);
    const sameChapter = last.current === chapter.id;
    last.current = chapter.id;

    const state = history.state as { sepra?: string } | null;
    // Next reloads the page on Back to an entry without its own fields, and a plain link makes
    // such an entry, so every new one gets a copy of the fields the first had.
    first.current ??= state;
    let id = state?.sepra;
    const y = id ? places.current[id] : undefined;
    if (!id) {
      id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      history.replaceState({ ...first.current, ...state, sepra: id }, "");
    }

    // Until the page has settled, its scrolling isn't the reader's, so don't record it
    stop.current();
    entry.current = "";
    const ready = () => (hash === "#mint" ? true : !!page(chapter.id) && (chapter.workspace || !!page(`${chapter.id}/${mod.id}`)));
    let frame = 0;
    let live = true;
    let placed = 0;
    const until = performance.now() + 2000;
    const done = () => {
      live = false;
      cancelAnimationFrame(frame);
      for (const e of ["wheel", "touchstart", "keydown"]) window.removeEventListener(e, done);
      entry.current = id;
    };
    for (const e of ["wheel", "touchstart", "keydown"]) window.addEventListener(e, done, { passive: true });
    stop.current = done;
    const settle = () => {
      if (!live) return;
      const late = performance.now() > until;
      if (y !== undefined) {
        // wait for the old section to leave and the new one to be tall enough
        const tall = document.documentElement.scrollHeight - window.innerHeight >= y;
        if (!placed && !late && !(ready() && tall)) return void (frame = requestAnimationFrame(settle));
        // Saved entries and the clock fill in just after, and can push the page along: hold the place
        placed ||= performance.now();
        if (Math.abs(window.scrollY - y) > 1) jumpTo(y);
        if (performance.now() - placed < 300) return void (frame = requestAnimationFrame(settle));
        return done();
      }
      const jump = opening || !sameChapter;
      if (!placed && !late && jump && !ready()) return void (frame = requestAnimationFrame(settle));
      if (!placed) {
        placed = performance.now();
        reveal(hash, jump, opening);
      } else if (jump && Math.abs(sectionTop(hash) ?? 0) > 1) reveal(hash, true, opening);
      // the front page above a section fills in just after: stay with the section while it does
      if (jump && performance.now() - placed < 1200) return void (frame = requestAnimationFrame(settle));
      done();
    };
    settle();
  }, [hash]);
}

/**
 * A section link (#command-schedule) opens below the chapter's front page, so bring its tabs
 * into view; a chapter link (#studies) goes to the top. Moving inside a chapter glides, a new
 * chapter is already in place when it appears.
 */
export function reveal(hash: string, jump: boolean, onLoad = false) {
  const { chapter } = parseHash(hash);
  const go = jump ? jumpTo : glideTo;
  if (chapter.workspace || !hash.startsWith(`#${chapter.id}-`)) {
    if (!onLoad) go(0);
    return;
  }
  const away = sectionTop(hash);
  if (away !== null) go(away + window.scrollY);
}

/** How far the open section's tabs are from their place under the bar; null for a link to a whole chapter. */
function sectionTop(hash: string): number | null {
  const { chapter } = parseHash(hash);
  if (chapter.workspace || !hash.startsWith(`#${chapter.id}-`)) return null;
  const tabs = document.querySelector<HTMLElement>(`#module-anchor[data-chapter="${chapter.id}"]`);
  return tabs && tabs.getBoundingClientRect().top - parseFloat(getComputedStyle(tabs).scrollMarginTop);
}
