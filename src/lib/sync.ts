"use client";

/**
 * Pro sync: mirrors every `lifeos:*` storage key to the account's rows in
 * Supabase (`public.user_data`) and pulls other devices' changes back.
 *
 * - Every write to a synced key is noted, with its time, in a "dirty" list
 *   (kept in storage, so nothing is lost on reload or offline).
 * - Dirty keys upload a couple of seconds after the last change.
 * - Changes from other devices are pulled on start, on focus and every 30s.
 *   When both sides changed a key, the later change wins.
 */
import { sb } from "@/lib/supabase";

const DIRTY = "lifeos-sync:dirty"; // { key: ms of last local change }
const META = "lifeos-sync:meta"; // { uid, cursor }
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
export const NOTES_TRASH = "lifeos:notes-trash";
const MERGE_LISTS = new Set(["lifeos:notes-pages", "lifeos:notes-courses"]);
const stamp = (o: { updatedAt?: number; createdAt?: number }) => o.updatedAt ?? o.createdAt ?? 0;

function parseArr(v: string | null): unknown[] {
  try {
    const a = JSON.parse(v ?? "[]");
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
function mergeValue(key: string, local: string, remote: string, remoteTrash: string[]): string | null {
  if (key === NOTES_TRASH) return JSON.stringify([...new Set([...(parseArr(local) as string[]), ...(parseArr(remote) as string[])])].slice(-3000));
  if (!MERGE_LISTS.has(key)) return null;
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

export type SyncState = "off" | "syncing" | "synced" | "offline" | "error";
export interface SyncStatus {
  state: SyncState;
  last: number | null;
  message?: string;
}

type Dirty = Record<string, number>;
type Meta = { uid: string; cursor: string };
type Row = { key: string; value: string | null; deleted: boolean; updated_at: string };

/* ---------- change tracking (installed once, works even when sync is off) ---------- */
let applying = false;
let dirtyCache: Dirty | null = null;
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
function readDirty(): Dirty {
  if (dirtyCache) return dirtyCache;
  try {
    dirtyCache = JSON.parse(rawGet(DIRTY) || "{}") as Dirty;
  } catch {
    dirtyCache = {};
  }
  return dirtyCache;
}
function writeDirty(d: Dirty) {
  dirtyCache = d;
  rawSet(DIRTY, JSON.stringify(d));
}
function markDirty(k: string) {
  const d = { ...readDirty(), [k]: Date.now() };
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
    if (before !== undefined && before !== v) markDirty(k);
  };
  proto.removeItem = function (k: string) {
    const had = this === window.localStorage && syncable(k) && !applying && this.getItem(k) !== null;
    remove.call(this, k);
    if (had) markDirty(k);
  };
}

/** Write remote values into storage without marking them as local changes, and tell open views. */
function applyRemote(rows: Row[]) {
  const changed: string[] = [];
  applying = true;
  try {
    for (const r of rows) {
      const cur = rawGet(r.key);
      if (r.deleted || r.value === null) {
        if (cur !== null) {
          try {
            localStorage.removeItem(r.key);
          } catch {}
          changed.push(r.key);
        }
      } else if (cur !== r.value) {
        try {
          localStorage.setItem(r.key, r.value);
        } catch {}
        changed.push(r.key);
        // useLocalStorage instances listen for this
        window.dispatchEvent(new CustomEvent("lifeos-storage", { detail: { key: r.key, raw: r.value } }));
      }
    }
  } finally {
    applying = false;
  }
  if (changed.length) window.dispatchEvent(new CustomEvent(SYNC_APPLIED, { detail: changed }));
  return changed.length;
}

/* ---------- engine ---------- */
const PAGE = 500;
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
        this.emit({ state: "synced", last: Date.now() });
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
    let meta = readMeta();
    const fresh = !meta || meta.uid !== this.uid;
    // A different account synced on this device last: don't upload its leftovers.
    const foreign = !!meta && meta.uid !== this.uid;
    if (foreign) writeDirty({});
    if (fresh) meta = { uid: this.uid, cursor: "1970-01-01T00:00:00Z" };
    meta = meta!;
    // Overlap by 10s so rows committed slightly out of order are never missed.
    let since = new Date(Date.parse(meta.cursor) - 10_000).toISOString();
    let newest = meta.cursor;
    const seen = new Set<string>();
    for (;;) {
      const { data, error } = await sb()
        .from("user_data")
        .select("key,value,deleted,updated_at")
        .gt("updated_at", since)
        .order("updated_at", { ascending: true })
        .limit(PAGE)
        .abortSignal(timeout());
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as Row[];
      const dirty = readDirty();
      const take: Row[] = [];
      let cleared = false;
      const remoteTrash = parseArr(rows.find((x) => x.key === NOTES_TRASH)?.value ?? null) as string[];
      for (const r of rows) {
        seen.add(r.key);
        const localAt = dirty[r.key];
        const mine = rawGet(r.key);
        if ((MERGE_LISTS.has(r.key) || r.key === NOTES_TRASH) && !r.deleted && r.value !== null && mine !== null && mine !== r.value && (localAt || fresh)) {
          const merged = mergeValue(r.key, mine, r.value, remoteTrash);
          if (merged !== null) {
            take.push({ ...r, value: merged });
            if (merged !== r.value) dirty[r.key] = Date.now(); // the combined list still has to go back up
            else delete dirty[r.key];
            cleared = true;
            continue;
          }
        }
        // On a device's first sync the account wins; after that, the later change wins.
        if (localAt && !fresh && localAt > Date.parse(r.updated_at)) continue; // ours is newer; push will send it
        if (localAt) {
          delete dirty[r.key];
          cleared = true;
        }
        take.push(r);
      }
      if (cleared) writeDirty({ ...dirty });
      applyRemote(take);
      if (rows.length) {
        const last = rows[rows.length - 1].updated_at;
        if (last > newest) newest = last;
        since = last;
      }
      if (rows.length < PAGE) break;
    }

    if (fresh && !foreign) {
      // First sync on this device: anything saved here that the account doesn't have yet goes up
      // (e.g. notes written before sync was switched on).
      const d = { ...readDirty() };
      const now = Date.now();
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && syncable(k) && !seen.has(k) && !(k in d)) d[k] = now;
      }
      writeDirty(d);
    }
    writeMeta({ uid: this.uid, cursor: newest });
  }

  private async push() {
    const snapshot = { ...readDirty() };
    const keys = Object.keys(snapshot);
    if (!keys.length) return;
    // group into requests of under ~1 MB
    const batches: { user_id: string; key: string; value: string | null; deleted: boolean }[][] = [[]];
    let size = 0;
    for (const key of keys) {
      const value = rawGet(key);
      const len = (value?.length ?? 0) + key.length;
      if (size + len > CHUNK_BYTES && batches[batches.length - 1].length) {
        batches.push([]);
        size = 0;
      }
      batches[batches.length - 1].push({ user_id: this.uid, key, value, deleted: value === null });
      size += len;
    }
    const failed: string[] = [];
    const send = async (rows: typeof batches[number]) => {
      const { error } = await sb().from("user_data").upsert(rows, { onConflict: "user_id,key" }).abortSignal(timeout());
      if (error) throw new Error(error.message);
      // forget only what didn't change again while uploading
      const d = { ...readDirty() };
      for (const r of rows) if (d[r.key] === snapshot[r.key]) delete d[r.key];
      writeDirty(d);
    };
    for (const rows of batches) {
      try {
        await send(rows);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/sync_quota|fetch|network|Failed to|abort|timed? ?out/i.test(msg)) throw e;
        // One bad row must not block the rest: send them one by one and report the ones that fail.
        for (const r of rows) {
          try {
            await send([r]);
          } catch (e2) {
            const m2 = e2 instanceof Error ? e2.message : String(e2);
            if (/sync_quota|fetch|network|Failed to|abort|timed? ?out/i.test(m2)) throw e2;
            failed.push(r.key);
          }
        }
      }
    }
    if (failed.length) {
      const names = failed.slice(0, 2).map((k) => k.replace(/^lifeos:/, "")).join(", ");
      throw new Error(`Couldn't sync ${failed.length} item${failed.length > 1 ? "s" : ""} (${names}${failed.length > 2 ? "…" : ""}); everything else is saved.`);
    }
  }
}
