"use client";

import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { belongsInside, onMove } from "@/lib/entry";
import { CLOUD } from "@/lib/supabaseKeys";

const loadPaper = () => import("@/components/layout/Shell");
const Paper = dynamic(() => loadPaper().then((m) => m.Shell), { loading: () => <div className="min-h-screen" /> });
/** Fetch the app's own code early, once someone at the door shows they mean to come in. */
export const warm = () => void loadPaper().catch(() => {});

// Someone who already has a paper: don't wait for the page to wake up before asking for it.
if (typeof document !== "undefined" && document.documentElement.dataset.inside !== undefined) warm();

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** The front door for a stranger, the paper for everyone who has one. The app's code is only fetched for the second. */
export function Entry({ children }: { children: ReactNode }) {
  const [inside, setInside] = useState(!CLOUD);
  useBeforePaint(() => {
    const go = (to: boolean) => {
      const root = document.documentElement;
      if (to) root.dataset.inside = "";
      else delete root.dataset.inside;
      setInside(to);
    };
    go(belongsInside());
    const onHash = () => belongsInside() && go(true);
    const off = onMove((to) => {
      go(to);
      window.scrollTo(0, 0);
    });
    window.addEventListener("hashchange", onHash);
    return () => {
      off();
      window.removeEventListener("hashchange", onHash);
    };
  }, []);
  return inside ? <Paper /> : <div className="door">{children}</div>;
}
