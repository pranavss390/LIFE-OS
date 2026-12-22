"use client";

import { useCallback, useEffect, useState } from "react";
import { CHAPTERS } from "@/lib/chapters";

/** Routes live in the hash — #studies or #studies-flashcards — so the app works as one static page. */
export function parseHash(hash: string) {
  // Record is part of Schedule now; old links and bookmarks still land there
  const h = hash.replace(/^#/, "").replace(/^command-progress$/, "command-schedule");
  const chapter = CHAPTERS.find((c) => h === c.id || h.startsWith(c.id + "-")) ?? CHAPTERS[0];
  // Authorities now sit with the case briefs
  const modId = h.slice(chapter.id.length + 1).replace(/^citations$/, "briefs");
  const mod = chapter.modules.find((m) => m.id === modId) ?? chapter.modules[0];
  return { chapter, mod };
}

export function useHashRoute() {
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const navigate = useCallback((h: string) => {
    window.location.hash = h;
  }, []);
  return { ...parseHash(hash), hash, navigate };
}
