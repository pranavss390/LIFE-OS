"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const PREFIX = "lifeos:";

/**
 * SSR-safe localStorage state.
 * Renders `initial` on the server and first client paint, then hydrates from
 * storage. `hydrated` lets components avoid flashing placeholder data.
 * Keeps tabs in sync through the `storage` event, and components in the same
 * tab in sync through a `lifeos-storage` event.
 */
const SAME_TAB = "lifeos-storage";

export function useLocalStorage<T>(key: string, initial: T) {
  const fullKey = PREFIX + key;
  const [value, setValue] = useState<T>(initial);
  const [hydrated, setHydrated] = useState(false);
  const initialRef = useRef(initial);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(fullKey);
      if (raw !== null) setValue(JSON.parse(raw) as T);
      else setValue(initialRef.current);
    } catch {
      /* corrupted entry — fall back to initial */
    }
    setHydrated(true);
  }, [fullKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const saved = window.localStorage.getItem(fullKey);
      // Only looking at a page must not save its empty default: sync would take that for a new
      // edit and could replace the real data from another device with it.
      if (saved === null && value === initialRef.current) return;
      const raw = JSON.stringify(value);
      if (saved === raw) return;
      window.localStorage.setItem(fullKey, raw);
      window.dispatchEvent(new CustomEvent(SAME_TAB, { detail: { key: fullKey, raw } }));
    } catch {
      /* quota exceeded or private mode */
    }
  }, [fullKey, value, hydrated]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== fullKey || e.newValue === null) return;
      try {
        setValue(JSON.parse(e.newValue) as T);
      } catch {}
    };
    const onLocal = (e: Event) => {
      const { key, raw } = (e as CustomEvent<{ key: string; raw: string | null }>).detail;
      if (key !== fullKey) return;
      if (raw === null) return setValue(initialRef.current); // removed on another device
      setValue((cur) => {
        if (JSON.stringify(cur) === raw) return cur;
        try {
          return JSON.parse(raw) as T;
        } catch {
          return cur;
        }
      });
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SAME_TAB, onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SAME_TAB, onLocal);
    };
  }, [fullKey]);

  const reset = useCallback(() => setValue(initialRef.current), []);

  return [value, setValue, { hydrated, reset }] as const;
}
