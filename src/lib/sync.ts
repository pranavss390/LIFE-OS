"use client";

/**
 * Pro sync: mirrors every `lifeos:*` storage key to the account's rows in
 * Supabase (`public.user_data`) and pulls other devices' changes back.
 *
 * - Every write to a synced key is noted, with its time, in a "dirty" list
 *   (kept in storage, so nothing is lost on reload or offline).
 * - Dirty keys upload a couple of seconds after the last change.
 * - Changes from other devices are pulled on start, on focus and every 30s.
 *   When both sides changed a list or record, the two are combined item by item
 *   (lib/merge.ts); for anything else the later change wins.
 * - A combinable key is only written over the exact copy it was combined with. If
 *   another device got there first, its copy is fetched and combined before retrying.
 * - A fingerprint of each key as last synced is kept too, so a change that was
 *   never noted (saved by an older version, say) is still found and uploaded.
 */
import { mergeable, mergeSaved } from "@/lib/merge";
import { sb } from "@/lib/supabase";

const DIRTY = "lifeos-sync:dirty"; // { key: ms of last local change }
const META = "lifeos-sync:meta"; // { uid, cursor, v, missed }
const BASE = "lifeos-sync:base"; // { key: fingerprint of the value last synced }
const VERS = "lifeos-sync:vers"; // { key: updated_at of the account's copy as last seen here }
/** A combinable key's value as it was before this device's unsent changes. */
const PRIOR = "lifeos-sync:prior:";
/** Device-only keys that never sync. */
const LOCAL_ONLY = new Set(["lifeos:pro-license", "lifeos:pro-seen", "lifeos:last-backup"]);
export const syncable = (k: string) => k.startsWith("lifeos:") && !LOCAL_ONLY.has(k);

/** Fired on window after remote changes are written; detail is the list of keys. */
export const SYNC_APPLIED = "lifeos-sync-applied";

/* ---------- list merging ----------
 * Notes keep their page and course lists as one value each. When two devices both
 * changed a list, keep both sides' items (newest copy of each) instead of letting
 * one device erase the other's new pages. Deleted ids live in a "trash" set so a
 * deletion isn't undone by the merge. */
const DC_KEY = "lifeos:digicampus";
export const NOTES_TRASH = "lifeos:notes-trash";
const MERGE_LISTS = new Set(["lifeos:notes-pages", "lifeos:notes-courses"]);
const stamp = (o: { updatedAt?: number; createdAt?: number }) => o.updatedAt ?? o.createdAt ?? 0;

/** Keys whose two copies can be combined, so one device must never blindly overwrite the other. */
const combines = (k: string) => MERGE_LISTS.has(k) || k === NOTES_TRASH || mergeable(k);

function parseArr(v: string | null): unknown[] {
  try {
    const a = JSON.parse(v ?? "[]");
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
function mergeValue(key: string, local: string, remote: string, remoteTrash: string[], localLater: boolean): string | null {
  if (key === NOTES_TRASH) return JSON.stringify([...new Set([...(parseArr(local) as string[]), ...(parseArr(remote) as string[])])].slice(-3000));
  if (!MERGE_LISTS.has(key)) return mergeSaved(key, rawGet(PRIOR + key), local, remote, localLater);
  const trash = new Set([...(parseArr(rawGet(NOTES_TRASH)) as string[]), ...remoteTrash]);
  type Item = { id: string; updatedAt?: number; createdAt?: number };
  const out = new Map<string, Item>();
  for (const it of [...(parseArr(remote) as Item[]), ...(parseArr(local) as Item[])]) {
    if (!it || typeof it.id !== "string" || trash.has(it.id)) continue;
    const cur = out.get(it.id);
    if (!cur || stamp(it) > stamp(cur)) out.set(it.id, it);
  }
  return JSON.stringify([...out.values()]);
}

/** Two copies written apart, with no version in common: every item of both, and `kept` where only one can stand. */
export function combineCopies(key: string, other: string, kept: string): string | null {
  if (key === NOTES_TRASH || MERGE_LISTS.has(key)) return mergeValue(key, other, kept, [], false);
  return mergeSaved(key, null, other, kept, false);
}

export type SyncState = "off" | "syncing" | "synced" | "offline" | "error";
export interface SyncStatus {
  state: SyncState;
  last: number | null;
  message?: string;
}

type Dirty = Record<string, number>;
/** `missed`: keys that didn't fit in this device's storage, fetched again every time. */
type Meta = { uid: string; cursor: string; v?: 2; missed?: string[] };
type Upload = { user_id: string; key: string; value: string | null; deleted: boolean };
type Row = { key: string; value: string | null; deleted: boolean; updated_at: string };

/* ---------- change tracking (installed once, works even when sync is off) ---------- */
let applying = false;
const dirtyListeners = new Set<() => void>();
let nativeSet: Storage["setItem"] | null = null;
let nativeRemove: Storage["removeItem"] | null = null;

function rawGet(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function rawSet(k: string, v: string) {
  try {
    (nativeSet ?? localStorage.setItem).call(localStorage, k, v);
  } catch {}
}
function rawRemove(k: string) {
  try {
    (nativeRemove ?? localStorage.removeItem).call(localStorage, k);
  } catch {}
}
/** Always read from storage: other open tabs add to these lists too. */
function readMap<T>(k: string): Record<string, T> {
  try {
    return (JSON.parse(rawGet(k) || "{}") ?? {}) as Record<string, T>;
  } catch {
    return {};
  }
}
const readDirty = () => readMap<number>(DIRTY);
const writeDirty = (d: Dirty) => rawSet(DIRTY, JSON.stringify(d));

/** Short fingerprint of a stored value; "-" stands for a deleted key. */
function print(v: string | null) {
  if (v === null) return "-";
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i);
    a = (Math.imul(a, 33) ^ c) | 0;
    b = (Math.imul(b, 31) + c) | 0;
  }
  return `${v.length.toString(36)}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}
function markSynced(rows: { key: string; value: string | null }[]) {
  if (!rows.length) return;
  const base = readMap<string>(BASE);
  for (const r of rows) base[r.key] = print(r.value);
  rawSet(BASE, JSON.stringify(base));
}
/** Nothing in it: what a page shows before anything is entered. */
export const isEmpty = (v: string | null) => v === null || /^\s*(null|""|\[\s*\]|\{\s*\})?\s*$/.test(v);

function localKeys() {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && syncable(k)) out.push(k);
  }
  return out;
}

/** When a DigiCampus sync was taken; between two of them the newer reading is always right. */
function dcTime(v: string | null) {
  try {
    return Date.parse((JSON.parse(v ?? "null") as { at?: string } | null)?.at ?? "") || 0;
  } catch {
    return 0;
  }
}
function markDirty(k: string, before: string | null) {
  const was = readDirty();
  // First change since the last sync: keep the copy both sides agree on, to combine against.
  if (!(k in was) && mergeable(k)) {
    if (before !== null && readMap<string>(BASE)[k] === print(before)) rawSet(PRIOR + k, before);
    else rawRemove(PRIOR + k);
  }
  const d = { ...was, [k]: Date.now() };
  writeDirty(d);
  dirtyListeners.forEach((f) => f());
}
function readMeta(): Meta | null {
  try {
    return JSON.parse(rawGet(META) || "null") as Meta | null;
  } catch {
    return null;
  }
}
function writeMeta(m: Meta) {
  rawSet(META, JSON.stringify(m));
}

export function installTracking() {
  if (typeof window === "undefined" || nativeSet) return;
  const proto = Storage.prototype;
  nativeSet = proto.setItem;
  nativeRemove = proto.removeItem;
  const set = nativeSet;
  const remove = nativeRemove;
  proto.setItem = function (k: string, v: string) {
    const before = this === window.localStorage && syncable(k) && !applying ? this.getItem(k) : undefined;
    set.call(this, k, v);
    if (before !== undefined && before !== v) markDirty(k, before);
  };
  proto.removeItem = function (k: string) {
    const before = this === window.localStorage && syncable(k) && !applying ? this.getItem(k) : null;
    remove.call(this, k);
    if (before !== null) markDirty(k, before);
  };
}

/** Changes made inside `f` are housekeeping, not edits to upload. */
export function withoutTracking(f: () => void) {
  const was = applying;
  applying = true;
  try {
    f();
  } finally {
    applying = was;
  }
}

/**
 * Write remote values into storage without marking them as local changes, and tell open views.
 * Returns the keys that couldn't be saved because this device's storage is full.
 */
function applyRemote(rows: Row[]): string[] {
  const changed: string[] = [];
  const missed: string[] = [];
  applying = true;
  try {
    for (const r of rows) {
      const value = r.deleted ? null : r.value;
      if (rawGet(r.key) === value) continue;
      try {
        if (value === null) localStorage.removeItem(r.key);
        else localStorage.setItem(r.key, value);
      } catch {
        missed.push(r.key);
        continue;
      }
      changed.push(r.key);
      // useLocalStorage instances listen for this
      window.dispatchEvent(new CustomEvent("lifeos-storage", { detail: { key: r.key, raw: value } }));
    }
  } finally {
    applying = false;
  }
  if (changed.length) window.dispatchEvent(new CustomEvent(SYNC_APPLIED, { detail: changed }));
  return missed;
}

/* ---------- engine ---------- */
const PAGE = 500;
const COLS = "key,value,deleted,updated_at";
const EPOCH = "1970-01-01T00:00:00Z";
/** A dropped connection can leave a request hanging forever; give up after 20s and retry. */
const timeout = () => AbortSignal.timeout(20_000);
/** The login library can stall before a request is even sent (offline token checks); never wait forever. */
function withTimeout<T>(p: Promise<T>, ms: number) {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("sync timed out")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}
const CHUNK_BYTES = 900_000;

export class SyncEngine {
  private uid: string;
  private onStatus: (s: SyncStatus) => void;
  private status: SyncStatus = { state: "syncing", last: null };
  private timer: ReturnType<typeof setTimeout> | null = null;
  private interval: ReturnType<typeof setInterval> | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  private stopped = false;
  /** Rows that didn't fit in this device's storage. */
  private missed = 0;
  private cleanups: (() => void)[] = [];

  constructor(uid: string, onStatus: (s: SyncStatus) => void) {
    this.uid = uid;
    this.onStatus = onStatus;
  }

  start() {
    installTracking();
    this.emit({ state: "syncing" });
    void this.cycle(true);
    const onDirty = () => this.schedule(2000);
    dirtyListeners.add(onDirty);
    const onFocus = () => void this.cycle();
    const onVis = () => (document.visibilityState === "visible" ? void this.cycle() : this.schedule(0));
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    document.addEventListener("visibilitychange", onVis);
    this.interval = setInterval(() => document.visibilityState === "visible" && void this.cycle(), 30_000);
    this.cleanups.push(() => {
      dirtyListeners.delete(onDirty);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    });
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.interval) clearInterval(this.interval);
    this.cleanups.forEach((f) => f());
  }

  syncNow() {
    return this.cycle();
  }

  /** Send everything waiting. True once the account has all of it. */
  async finish() {
    for (let i = 0; i < 3; i++) {
      await this.cycle();
      if (!Object.keys(readDirty()).length) return !this.missed && this.status.state === "synced";
    }
    return false;
  }

  /** After sign-out or an account switch, a reply still on its way must not be written here. */
  private check() {
    if (this.stopped) throw new Error("sync stopped");
  }

  private emit(s: Partial<SyncStatus>) {
    this.status = { ...this.status, message: undefined, ...s };
    if (!this.stopped) this.onStatus(this.status);
  }

  /** While offline, try again every 10s so pending changes go up as soon as the connection is back. */
  private retrySoon() {
    if (!this.timer) this.schedule(10_000);
  }

  private schedule(ms: number) {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.cycle();
    }, ms);
  }

  /** One pull + push. Calls that arrive mid-run queue a single follow-up. */
  private cycle(first = false): Promise<void> {
    if (this.stopped) return Promise.resolve();
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      await Promise.resolve(); // make sure `running` is set before anything below can finish
      try {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          this.emit({ state: "offline" });
          this.retrySoon();
          return;
        }
        if (Object.keys(readDirty()).length || first) this.emit({ state: "syncing" });
        await withTimeout(
          (async () => {
            await this.pull(first);
            await this.push();
          })(),
          45_000,
        );
        if (this.missed) this.emit({ state: "error", message: `This device's storage for Sepra is full, so ${this.missed} item${this.missed > 1 ? "s" : ""} couldn't be saved here. Delete some notes to make room.` });
        else this.emit({ state: "synced", last: Date.now() });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/sync_quota/.test(msg)) this.emit({ state: "error", message: "Your synced data is over the 50 MB limit. Delete some notes to keep syncing." });
        else if (/fetch|network|Failed to|abort|timed? ?out/i.test(msg)) {
          this.emit({ state: "offline" });
          this.retrySoon();
        }
        else this.emit({ state: "error", message: msg });
      } finally {
        this.running = null;
        if (this.again && !this.stopped) {
          this.again = false;
          this.schedule(500);
        }
      }
    })();
    return this.running;
  }

  private async pull(first: boolean) {
    const saved = readMeta();
    const fresh = !saved || saved.uid !== this.uid;
    // A different account synced on this device last: don't upload its leftovers.
    const foreign = !!saved && saved.uid !== this.uid;
    // Synced before fingerprints existed: compare everything with the account once.
    const recheck = !fresh && saved.v !== 2;
    const cursor = fresh ? EPOCH : saved.cursor;
    if (foreign) {
      rawSet(VERS, "{}");
      writeDirty({});
      rawSet(BASE, "{}");
      markSynced(localKeys().map((key) => ({ key, value: rawGet(key) })));
    } else if (first && !fresh && !recheck) this.findUnnoted();

    const seen = new Set<string>();
    const missed = new Set(fresh || recheck ? [] : saved.missed);
    const take = (rows: Row[]) => {
      this.check();
      rows.forEach((r) => seen.add(r.key));
      this.merge(rows, { fresh, foreign, recheck, cursor }, missed);
    };

    // Every time, not only at the start: an old copy here must never be edited and sent back up.
    if (missed.size) {
      const { data, error } = await sb().from("user_data").select(COLS).in("key", [...missed].slice(0, 100)).abortSignal(timeout());
      if (error) throw new Error(error.message);
      take((data ?? []) as Row[]);
    }

    // Overlap by 10s so rows committed slightly out of order are never missed.
    let since = recheck ? EPOCH : new Date(Date.parse(cursor) - 10_000).toISOString();
    let newest = cursor;
    for (;;) {
      const { data, error } = await sb()
        .from("user_data")
        .select(COLS)
        .gt("updated_at", since)
        .order("updated_at", { ascending: true })
        .limit(PAGE)
        .abortSignal(timeout());
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as Row[];
      take(rows);
      if (rows.length) {
        const last = rows[rows.length - 1].updated_at;
        if (last > newest) newest = last;
        since = last;
      }
      if (rows.length < PAGE) break;
    }

    this.check();
    if ((fresh && !foreign) || recheck) {
      // Anything saved here that the account doesn't have yet goes up
      // (e.g. notes written before sync was switched on).
      const d = readDirty();
      const now = Date.now();
      for (const k of localKeys()) if (!seen.has(k) && !(k in d) && !isEmpty(rawGet(k))) d[k] = now;
      writeDirty(d);
    }
    writeMeta({ uid: this.uid, cursor: newest, v: 2, ...(missed.size ? { missed: [...missed] } : {}) });
    this.missed = missed.size;
  }

  /** Changes on this device that were never noted: values that differ from what was last synced. */
  private findUnnoted() {
    const base = readMap<string>(BASE);
    const d = readDirty();
    const now = Date.now();
    let found = false;
    for (const k of localKeys()) {
      if (k in d) continue;
      const v = rawGet(k);
      if (k in base ? base[k] === print(v) : isEmpty(v)) continue;
      d[k] = now;
      found = true;
    }
    if (found) writeDirty(d);
  }

  /** Settle a batch of account rows against this device: take each one, or keep ours for upload. */
  private merge(rows: Row[], on: { fresh: boolean; foreign: boolean; recheck: boolean; cursor: string }, missed: Set<string>) {
    const dirty = readDirty();
    const base = readMap<string>(BASE);
    const now = Date.now();
    const take: Row[] = [];
    const known: { key: string; value: string | null }[] = [];
    const priors: [string, string][] = [];
    const vers = readMap<string>(VERS);
    const oldVers = { ...vers };
    const remoteTrash = parseArr(rows.find((x) => x.key === NOTES_TRASH)?.value ?? null) as string[];
    for (const r of rows) {
      const theirs = r.deleted ? null : r.value;
      const mine = rawGet(r.key);
      const localAt = dirty[r.key];
      vers[r.key] = r.updated_at;
      if (mine === theirs) {
        delete dirty[r.key];
        missed.delete(r.key);
        known.push({ key: r.key, value: theirs });
        continue;
      }
      // Unchanged since we last synced it (often our own upload coming back), so any difference is
      // a newer edit here, or a row that didn't fit and is being tried again.
      if (localAt && base[r.key] === print(theirs)) continue;

      if (combines(r.key) && theirs !== null && mine !== null && !on.foreign && (localAt || on.fresh || on.recheck)) {
        const merged = mergeValue(r.key, mine, theirs, remoteTrash, !!localAt && localAt > Date.parse(r.updated_at));
        if (merged !== null) {
          take.push({ ...r, value: merged });
          known.push({ key: r.key, value: theirs });
          if (merged !== theirs) {
            dirty[r.key] = now; // the combined list still has to go back up
            priors.push([r.key, theirs]);
          } else delete dirty[r.key];
          continue;
        }
      }

      let keep: boolean;
      const [mineAt, theirsAt] = r.key === DC_KEY && !on.foreign ? [dcTime(mine), dcTime(theirs)] : [0, 0];
      if (mineAt && theirsAt) keep = mineAt > theirsAt;
      else if (on.fresh) keep = !on.foreign && !isEmpty(mine) && isEmpty(theirs) && !r.deleted;
      else if (localAt && !(on.recheck && isEmpty(mine) && !isEmpty(theirs))) keep = localAt > Date.parse(r.updated_at);
      else if (on.recheck) {
        // We had already seen this row, so ours changed later without being noted. An empty value on
        // either side is most likely an untouched page's default, never a reason to drop real data.
        const already = Date.parse(r.updated_at) <= Date.parse(on.cursor);
        keep = !isEmpty(mine) && (already || (isEmpty(theirs) && !r.deleted));
      } else keep = false;

      if (keep) {
        dirty[r.key] = localAt ?? now;
        known.push({ key: r.key, value: theirs });
      } else {
        delete dirty[r.key];
        take.push(r);
        known.push({ key: r.key, value: theirs });
      }
    }
    const full = new Set(applyRemote(take));
    for (const k of full) {
      delete dirty[k];
      // Still holding the old copy, so an edit to it must not pass for an edit to the new one.
      if (oldVers[k]) vers[k] = oldVers[k];
      else delete vers[k];
    }
    writeDirty(dirty);
    rawSet(VERS, JSON.stringify(vers));
    for (const [k, v] of priors) if (!full.has(k)) rawSet(PRIOR + k, v);
    take.forEach((r) => (full.has(r.key) ? missed.add(r.key) : missed.delete(r.key)));
    // What didn't fit keeps its old fingerprint, so the old copy here is never uploaded over it.
    markSynced(known.filter((k) => !full.has(k.key)));
  }

  private async push() {
    // Another device can write between our read and our write; combine with its copy and go again.
    for (let i = 0; i < 5; i++) {
      const beaten = await this.pushOnce();
      if (!beaten.length) return;
      const { data, error } = await sb().from("user_data").select(COLS).in("key", beaten).abortSignal(timeout());
      if (error) throw new Error(error.message);
      this.check();
      this.merge((data ?? []) as Row[], { fresh: false, foreign: false, recheck: false, cursor: EPOCH }, new Set());
    }
    this.schedule(2000);
  }

  /** Writes one combinable key over the copy we last saw. False if the account's copy has moved on since. */
  private async writeOver(row: Upload) {
    const seen = readMap<string>(VERS)[row.key];
    const table = sb().from("user_data");
    const { data, error } = seen
      ? await table.update({ value: row.value, deleted: row.deleted }).eq("user_id", row.user_id).eq("key", row.key).eq("updated_at", seen).select("updated_at").abortSignal(timeout())
      : await table.insert(row).select("updated_at").abortSignal(timeout());
    if (error?.code === "23505") return false; // already there, and we hadn't seen it
    if (error) throw new Error(error.message);
    if (!data?.length) return false;
    this.check();
    rawSet(VERS, JSON.stringify({ ...readMap<string>(VERS), [row.key]: data[0].updated_at }));
    return true;
  }

  /** One pass over everything waiting. Returns the keys another device wrote first. */
  private async pushOnce(): Promise<string[]> {
    const snapshot = { ...readDirty() };
    const keys = Object.keys(snapshot);
    const beaten: string[] = [];
    if (!keys.length) return beaten;
    // Combinable keys go one by one, each checked against the account's copy; the rest are
    // grouped into requests of under ~1 MB.
    const batches: Upload[][] = [[]];
    let size = 0;
    for (const key of keys) {
      const value = rawGet(key);
      const row = { user_id: this.uid, key, value, deleted: value === null };
      if (combines(key)) {
        batches.unshift([row]);
        continue;
      }
      const len = (value?.length ?? 0) + key.length;
      if (size + len > CHUNK_BYTES && batches[batches.length - 1].length) {
        batches.push([]);
        size = 0;
      }
      batches[batches.length - 1].push(row);
      size += len;
    }
    const failed: string[] = [];
    const send = async (rows: Upload[]) => {
      this.check();
      if (combines(rows[0].key)) {
        if (!(await this.writeOver(rows[0]))) return void beaten.push(rows[0].key);
      } else {
        const { error } = await sb().from("user_data").upsert(rows, { onConflict: "user_id,key" }).abortSignal(timeout());
        if (error) throw new Error(error.message);
      }
      this.check();
      // forget only what didn't change again while uploading
      const d = { ...readDirty() };
      for (const r of rows) {
        if (d[r.key] === snapshot[r.key]) {
          delete d[r.key];
          rawRemove(PRIOR + r.key);
        } else if (mergeable(r.key) && r.value !== null) rawSet(PRIOR + r.key, r.value);
      }
      writeDirty(d);
      markSynced(rows);
    };
    const stops = /sync_quota|sync stopped|fetch|network|Failed to|abort|timed? ?out/i;
    for (const rows of batches) {
      if (!rows.length) continue;
      try {
        await send(rows);
      } catch (e) {
        if (stops.test(e instanceof Error ? e.message : String(e))) throw e;
        // One bad row must not block the rest: send them one by one and report the ones that fail.
        for (const r of rows) {
          try {
            if (rows.length === 1) throw e;
            await send([r]);
          } catch (e2) {
            if (stops.test(e2 instanceof Error ? e2.message : String(e2))) throw e2;
            failed.push(r.key);
          }
        }
      }
    }
    if (failed.length) {
      const names = failed.slice(0, 2).map((k) => k.replace(/^lifeos:/, "")).join(", ");
      throw new Error(`Couldn't sync ${failed.length} item${failed.length > 1 ? "s" : ""} (${names}${failed.length > 2 ? "…" : ""}); everything else is saved.`);
    }
    return beaten;
  }
}
