"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { CHAPTERS, SETTINGS } from "@/lib/chapters";

/** Sections that were merged into another: old links and bookmarks still land in the right place. */
const MOVED: Record<string, string> = {
  "command-progress": "command-schedule",
  "command-reminders": "command-priorities",
  "command-notes": "notes",
  "studies-citations": "studies-briefs",
  "health-disciplines": "health-daily",
  "health-hydration": "health-daily",
  "command-settings": "settings",
  "studies-settings": "settings-studies",
  "notes-settings": "settings-notes",
  "health-settings": "settings-body",
  "mind-settings": "settings-body",
};

/** Routes live in the hash — #studies or #studies-flashcards — so the app works as one static page. */
export function parseHash(hash: string) {
  const raw = hash.replace(/^#/, "");
  const h = MOVED[raw] ?? raw;
  const chapter = [...CHAPTERS, SETTINGS].find((c) => h === c.id || h.startsWith(c.id + "-")) ?? CHAPTERS[0];
  const modId = h.slice(chapter.id.length + 1);
  const mod = chapter.modules.find((m) => m.id === modId) ?? chapter.modules[0];
  return { chapter, mod };
}

/** Layout effects don't run on the server, so use a plain one there. */
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function useHashRoute() {
  // `deep`: the page was opened on something other than the first chapter's first section
  const [route, setRoute] = useState({ hash: "", deep: false });
  // Read before the first paint, or a saved link would show Command for a moment.
  useBeforePaint(() => {
    const read = () => setRoute((r) => ({ ...r, hash: window.location.hash }));
    const { chapter, mod } = parseHash(window.location.hash);
    setRoute({ hash: window.location.hash, deep: chapter !== CHAPTERS[0] || mod !== CHAPTERS[0].modules[0] });
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const navigate = useCallback((h: string) => {
    window.location.hash = h;
  }, []);
  return { ...parseHash(route.hash), ...route, navigate };
}
