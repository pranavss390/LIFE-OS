"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const PREFIX = "lifeos:";

/**
 * SSR-safe localStorage state.
 * Renders `initial` on the server and first client paint, then hydrates from
 * storage. `hydrated` lets components avoid flashing placeholder data.
 * Keeps tabs in sync through the `storage` event.
 */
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
      window.localStorage.setItem(fullKey, JSON.stringify(value));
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
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [fullKey]);

  const reset = useCallback(() => setValue(initialRef.current), []);

  return [value, setValue, { hydrated, reset }] as const;
}
