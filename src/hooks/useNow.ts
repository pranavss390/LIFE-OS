"use client";

import { useEffect, useState } from "react";

/** Current time, re-rendered every `intervalMs`. Null until mounted (avoids hydration mismatch). */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
