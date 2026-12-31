"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * The press: `print(page)` lays the page out of sight, waits for its type and pictures, then opens
 * the browser's print window with nothing else on the paper. Put `sheet` anywhere in the component.
 */
export function usePress() {
  const [page, setPage] = useState<React.ReactNode>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!page) return;
    let live = true;
    const root = document.documentElement;
    const done = () => setPage(null);
    const go = async () => {
      const until = performance.now() + 4000;
      await document.fonts.ready;
      while (live && performance.now() < until && [...(box.current?.querySelectorAll("canvas") ?? [])].some((c) => !c.dataset.drawn)) await new Promise((r) => setTimeout(r, 60));
      if (!live) return;
      root.dataset.printing = "";
      window.addEventListener("afterprint", done, { once: true });
      window.print();
    };
    void go();
    return () => {
      live = false;
      delete root.dataset.printing;
      window.removeEventListener("afterprint", done);
    };
  }, [page]);

  const sheet =
    page &&
    createPortal(
      <div ref={box} className="press-sheet" aria-hidden>
        {page}
      </div>,
      document.body,
    );
  return { sheet, print: (p: React.ReactNode) => setPage(p), busy: !!page };
}
