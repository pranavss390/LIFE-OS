"use client";

import Lenis from "lenis";
import { useEffect } from "react";

let lenis: Lenis | null = null;

/** Go to a height at once, ending any glide still running. */
export function jumpTo(y: number) {
  // Lenis measures the page now and then; a section that just changed has a new height
  lenis?.resize();
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
}
/** Travel to a height. */
export function glideTo(y: number) {
  lenis?.resize();
  if (lenis) lenis.scrollTo(y, { duration: 0.45, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else window.scrollTo({ top: y, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

/** A light glide on the mouse wheel. Off for people who ask for reduced motion. */
export function SmoothScroll() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const it = (lenis = new Lenis({ lerp: 0.2, allowNestedScroll: true }));
    let id = requestAnimationFrame(function raf(t) {
      it.raf(t);
      id = requestAnimationFrame(raf);
    });
    return () => {
      cancelAnimationFrame(id);
      it.destroy();
      if (lenis === it) lenis = null;
    };
  }, []);
  return null;
}
