"use client";

import { useMemo } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useNow } from "@/hooks/useNow";
import { addDays, SCHEDULE_SEED, type Block } from "@/lib/plan";
import { ATTENDANCE_DEFAULT, classesOf, courseStats, sittingKey, type AttendanceCfg, type Sitting, type SittingLog } from "@/lib/classes";
import { dcBaselines, dcMarks, dcRegister, type DcData } from "@/lib/digicampus";
import { dayKey } from "@/lib/utils";
import type { Term } from "@/components/command/TermPlanner";

/**
 * Everything Classes and Attendance share. Classes live in the one `schedule` list.
 * Attendance numbers come only from the DigiCampus sync; Sepra keeps class notes.
 */
export function useClassData() {
  const [blocks, setBlocks, { hydrated }] = useLocalStorage<Block[]>("schedule", SCHEDULE_SEED);
  const [log, setLog] = useLocalStorage<SittingLog>("class-sessions", {});
  const [cfg, setCfg] = useLocalStorage<AttendanceCfg>("attendance", ATTENDANCE_DEFAULT);
  const [dc, setDc] = useLocalStorage<DcData | null>("digicampus", null);
  const [term] = useLocalStorage<Term | null>("term", null);
  const now = useNow(60_000);
  const today = now ? dayKey(now) : "";

  const classes = useMemo(() => classesOf(blocks), [blocks]);
  const base = useMemo(() => dcBaselines(dc), [dc]);
  const marks = useMemo(() => dcMarks(dc), [dc]);
  const lessons = useMemo(() => dcRegister(dc), [dc]);
  const from = term?.start && term.start <= today ? term.start : dc?.term?.starts && dc.term.starts <= today ? dc.term.starts : today ? addDays(today, -56) : "";
  // Attendance counts classes only: up to the last class, not through the exams after it
  const termEnd = term?.classesEnd || term?.end || dc?.term?.ends || undefined;
  const stats = useMemo(
    () => (now ? courseStats({ classes, base, lessons, target: cfg.target, from, now, termEnd }) : []),
    // `now` ticks each minute; that is often enough for "has this class started"
    [classes, base, lessons, cfg.target, from, now, termEnd],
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

  return { hydrated, blocks, setBlocks, classes, log, setSitting, cfg, setCfg, dc, setDc, base, marks, term, now, today, from, termEnd, stats };
}
