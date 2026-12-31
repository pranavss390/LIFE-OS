"use client";

/**
 * The accomplishment log: things done, with when. Tasks ticked off, things logged by hand
 * and study-together sessions are written here. Focus sessions, meditation, habits, workouts
 * and finished schedule blocks are read from where those pages already keep them.
 */
import { dayKey } from "@/lib/utils";
import { readSaved, saveRaw } from "@/lib/shape";

export interface Done {
  id: string;
  /** the task (etc.) this came from, so un-ticking removes it */
  refId?: string;
  at: number;
  day: string;
  kind: "task" | "manual" | "together";
  title: string;
  mins?: number;
  category?: "class" | "study" | "body" | "mind" | "admin";
}

const KEY = "lifeos:done-log";

export function readDone(): Done[] {
  try {
    return readSaved<Done[]>("done-log", localStorage.getItem(KEY), []);
  } catch {
    return [];
  }
}
function write(list: Done[]) {
  const raw = JSON.stringify(list.slice(-5000));
  if (!saveRaw(KEY, raw)) return;
  window.dispatchEvent(new CustomEvent("lifeos-storage", { detail: { key: KEY, raw } }));
}

export function addDone(e: Omit<Done, "id" | "at" | "day"> & { at?: number }) {
  const list = readDone();
  const at = e.at ?? Date.now();
  if (e.refId && list.some((x) => x.refId === e.refId && x.day === dayKey(new Date(at)))) return;
  write([...list, { ...e, id: Math.random().toString(36).slice(2, 10), at, day: dayKey(new Date(at)) }]);
}
export function removeDoneRef(refId: string) {
  const list = readDone();
  const keep = list.filter((x) => x.refId !== refId);
  if (keep.length !== list.length) write(keep);
}
