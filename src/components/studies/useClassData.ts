"use client";

import { useMemo } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { addDays, SCHEDULE_SEED, type Block } from "@/lib/plan";
import { ATTENDANCE_DEFAULT, classesOf, courseStats, sittingKey, type AttendanceCfg, type Mark, type Sitting, type SittingLog } from "@/lib/classes";
import { dcBaselines, dcMarks, type DcData } from "@/lib/digicampus";
import { dayKey } from "@/lib/utils";
import type { Term } from "@/components/command/TermPlanner";

/** Everything Classes and Attendance share. Classes live in the one `schedule` list. */
export function useClassData() {
  const [blocks, setBlocks, { hydrated }] = useLocalStorage<Block[]>("schedule", SCHEDULE_SEED);
  const [log, setLog] = useLocalStorage<SittingLog>("class-sessions", {});
  const [cfg, setCfg] = useLocalStorage<AttendanceCfg>("attendance", ATTENDANCE_DEFAULT);
  const [dc, setDc] = useLocalStorage<DcData | null>("digicampus", null);
  const [term] = useLocalStorage<Term | null>("term", null);
  const now = useNow(60_000);
  const today = now ? dayKey(now) : "";

  const classes = useMemo(() => classesOf(blocks), [blocks]);
  // Synced DigiCampus totals win over hand-typed ones for the same course.
  const base = useMemo(() => ({ ...cfg.base, ...dcBaselines(dc) }), [cfg.base, dc]);
  const marks = useMemo(() => dcMarks(dc), [dc]);
  const from = term?.start && term.start <= today ? term.start : dc?.term?.starts && dc.term.starts <= today ? dc.term.starts : today ? addDays(today, -56) : "";
  const termEnd = term?.end || dc?.term?.ends || undefined;
  const stats = useMemo(
    () => (now ? courseStats({ classes, log, cfg: { ...cfg, base }, from, now, termEnd }) : []),
    // `now` ticks each minute; that is often enough for "has this class started"
    [classes, log, cfg, base, from, now, termEnd],
  );

  const setSitting = (blockId: string, date: string, patch: Partial<Sitting>) =>
    setLog((l) => {
      const k = sittingKey(blockId, date);
      const next: Sitting = { ...l[k], ...patch };
      (Object.keys(next) as (keyof Sitting)[]).forEach((f) => (next[f] === undefined || next[f] === "") && delete next[f]);
      const out = { ...l };
      if (Object.keys(next).length) out[k] = next;
      else delete out[k];
      return out;
    });
  const mark = (blockId: string, date: string, m: Mark | undefined) => setSitting(blockId, date, { mark: m });

  return { hydrated, blocks, setBlocks, classes, log, setSitting, mark, cfg, setCfg, dc, setDc, base, marks, term, now, today, from, termEnd, stats };
}
