"use client";

import { useMemo } from "react";
import type { TermEvent } from "@/components/command/termCore";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { closingDay, type Issues } from "@/lib/late";
import { blocksOn, type Block } from "@/lib/plan";
import { useExtras } from "@/lib/record";
import { dayKey, toMinutes } from "@/lib/utils";

const none: never[] = [];

/** The day the late edition is about, once the day is over; null while there is still a day to read about. */
export function useLate(now: Date | null): { day: string; closed: boolean } | null {
  const [blocks, , { hydrated }] = useLocalStorage<Block[]>("schedule", none);
  const [done] = useLocalStorage<Record<string, string[]>>("block-done", {});
  const [events] = useLocalStorage<TermEvent[]>("term-events", none);
  const [tasks] = useLocalStorage<{ done: boolean }[]>("tasks", none);
  const [issues] = useLocalStorage<Issues>("issues", {});
  const extras = useExtras();
  return useMemo(() => {
    if (!now || !hydrated) return null;
    const today = dayKey(now);
    const due = events.filter((e) => e.kind !== "holiday" && (e.end && e.end > e.start ? e.end : e.start) === today && e.time).map((e) => toMinutes(e.time!));
    const used = (d: string) => !!issues[d] || blocksOn(blocks, d).length > 0 || !!done[d]?.length || extras(d).length > 0 || (d === today && tasks.some((t) => !t.done));
    const day = closingDay(now, today, blocks, done, due, used);
    return day ? { day, closed: !!issues[day] } : null;
  }, [now, hydrated, blocks, done, events, tasks, issues, extras]);
}
