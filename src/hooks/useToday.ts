"use client";

import { useEffect, useState } from "react";
import { dayKey } from "@/lib/utils";

/** Today's date key, moving on at midnight while the page stays open. "" until mounted (avoids hydration mismatch). */
export function useToday() {
  const [today, setToday] = useState("");
  useEffect(() => {
    const check = () => setToday(dayKey());
    check();
    // Timers sleep with a locked phone, so also look again whenever the page comes back.
    const id = setInterval(check, 15_000);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}
