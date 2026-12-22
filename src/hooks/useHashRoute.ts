"use client";

import { useCallback, useEffect, useState } from "react";
import { CHAPTERS } from "@/lib/chapters";

/** Sections that were merged into another: old links and bookmarks still land in the right place. */
const MOVED: Record<string, string> = {
  "command-progress": "command-schedule",
  "command-reminders": "command-priorities",
  "command-notes": "notes",
  "studies-citations": "studies-briefs",
  "health-disciplines": "health-daily",
  "health-hydration": "health-daily",
};

/** Routes live in the hash — #studies or #studies-flashcards — so the app works as one static page. */
export function parseHash(hash: string) {
  const raw = hash.replace(/^#/, "");
  const h = MOVED[raw] ?? raw;
  const chapter = CHAPTERS.find((c) => h === c.id || h.startsWith(c.id + "-")) ?? CHAPTERS[0];
  const modId = h.slice(chapter.id.length + 1);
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
