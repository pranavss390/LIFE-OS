"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readSaved, saveRaw } from "@/lib/shape";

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
  const [value, setState] = useState<T>(initial);
  const [hydrated, setHydrated] = useState(false);
  const initialRef = useRef(initial);
  // Whether the value on hand was changed here. Only then is it written: a copy passed on by another
  // component can already be out of date, and writing it back would undo the newer change.
  const mine = useRef(false);
  const self = useRef({});

  const setValue = useCallback<typeof setState>((v) => {
    mine.current = true;
    setState(v);
  }, []);

  useEffect(() => {
    try {
      setState(readSaved(key, window.localStorage.getItem(fullKey), initialRef.current));
    } catch {
      /* storage is switched off in this browser: carry on without it */
    }
    setHydrated(true);
  }, [key, fullKey]);

  useEffect(() => {
    if (!hydrated || !mine.current) return;
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(fullKey);
    } catch {}
    // Only looking at a page must not save its empty default: sync would take that for a new
    // edit and could replace the real data from another device with it.
    if (saved === null && value === initialRef.current) return;
    const raw = JSON.stringify(value);
    if (saved === raw) return;
    if (saveRaw(fullKey, raw)) window.dispatchEvent(new CustomEvent(SAME_TAB, { detail: { key: fullKey, raw, from: self.current } }));
  }, [fullKey, value, hydrated]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== fullKey || e.newValue === null) return;
      mine.current = false;
      setState(readSaved(key, e.newValue, initialRef.current));
    };
    const onLocal = (e: Event) => {
      const { key, raw, from } = (e as CustomEvent<{ key: string; raw: string | null; from?: object }>).detail;
      if (key !== fullKey || from === self.current) return;
      mine.current = false;
      if (raw === null) return setState(initialRef.current); // removed on another device
      setState((cur) => {
        if (JSON.stringify(cur) === raw) return cur;
        return readSaved(key, raw, initialRef.current);
      });
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SAME_TAB, onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SAME_TAB, onLocal);
    };
  }, [key, fullKey]);

  const reset = useCallback(() => setValue(initialRef.current), [setValue]);

  return [value, setValue, { hydrated, reset }] as const;
}
