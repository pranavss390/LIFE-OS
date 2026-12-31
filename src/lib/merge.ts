/**
 * Combining two devices' copies of the same saved list or record, item by item.
 * `base` is the copy both devices last agreed on: with it, an item missing from one
 * side is known to be deleted there rather than new on the other. Without it, both
 * sides' items are kept.
 */

/** "fields": two edits to one item are combined field by field. "items": the later copy of an item wins whole. "writing": like "fields", but one box written in on both devices keeps both texts. */
type How = "fields" | "items" | "max" | "writing";
const HOW: Record<string, How> = {
  tasks: "fields",
  briefs: "fields",
  reading: "fields",
  metrics: "fields",
  schedule: "items",
  reminders: "items",
  flashcards: "items",
  citations: "items",
  checkins: "items",
  habits: "items",
  notes: "items",
  recipes: "items",
  "done-log": "items",
  "term-events": "items",
  journal: "writing",
  issues: "items",
  "class-sessions": "fields",
  "workout-sessions": "fields",
  "habit-checks": "fields",
  "block-log": "fields",
  "block-done": "fields",
  "block-missed": "fields",
  hydration: "fields",
  "pomodoro-log": "max",
  "meditation-log": "max",
};

const how = (key: string) => HOW[key.replace(/^lifeos:/, "")];
export const mergeable = (key: string) => how(key) !== undefined;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
/** Same content, whatever order the fields were written in. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => k in b && same(a[k], b[k]));
  }
  return false;
}

const blank = (v: unknown) => v === "" || v === null || v === undefined;

/** What names an item in a list: its id, or its date for one-a-day entries. Null if the list can't be matched up. */
function names(list: unknown[]): string[] | null {
  const out = list.map((x) => (typeof x === "string" ? x : isObj(x) ? (x.id ?? x.date) : undefined));
  return out.every((x): x is string => typeof x === "string") && new Set(out).size === out.length ? out : null;
}

/** Two texts written from the same start: what they share once, then each one's own words, earlier first. */
function both(mine: string, theirs: string, base: string, mineLater: boolean): string {
  const [first, last] = mineLater ? [theirs, mine] : [mine, theirs];
  if (last.includes(first)) return last;
  if (first.includes(last)) return first;
  const start = base && first.startsWith(base) && last.startsWith(base) ? base.length : 0;
  return `${first.trimEnd()}\n\n${last.slice(start).trim()}`;
}

function merge(base: unknown, mine: unknown, theirs: unknown, mineLater: boolean, mode: How, inItem = false): unknown {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  // Nothing agreed yet (a journal day just begun on both): a box left blank never beats a filled one.
  if (base === undefined && blank(mine) !== blank(theirs)) return blank(mine) ? theirs : mine;
  const later = mineLater ? mine : theirs;
  if (mode === "writing" && typeof mine === "string" && typeof theirs === "string") return both(mine, theirs, typeof base === "string" ? base : "", mineLater);

  if (mode === "max" && typeof mine === "number" && typeof theirs === "number") return Math.max(mine, theirs);

  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const m = names(mine);
    const t = names(theirs);
    if (!m || !t) return later;
    const b = Array.isArray(base) ? base : [];
    const at = (list: unknown[], ids: string[]) => new Map(ids.map((id, i) => [id, list[i]]));
    const [M, T, B] = [at(mine, m), at(theirs, t), at(b, names(b) ?? [])];
    const settled = (id: string) => one(B, M, T, id, mineLater, mode);
    // The later side's order, with the other side's extra items put back beside the item they followed.
    const [order, extra] = mineLater ? [[...m], t] : [[...t], m];
    extra.forEach((id, i) => {
      if (!order.includes(id)) order.splice(i ? order.indexOf(extra[i - 1]) + 1 : 0, 0, id);
    });
    return order.map(settled).filter((x) => x !== GONE);
  }

  if (isObj(mine) && isObj(theirs)) {
    if (inItem && mode === "items") return later;
    const [M, T, B] = [mine, theirs, isObj(base) ? base : {}].map((o) => new Map(Object.entries(o)));
    const out: Obj = {};
    for (const k of new Set([...M.keys(), ...T.keys()])) {
      const v = one(B, M, T, k, mineLater, mode);
      if (v !== GONE) out[k] = v;
    }
    return out;
  }
  return later;
}

const GONE = Symbol("deleted");
/** One item: kept if either side added or changed it, dropped if one side deleted it and the other left it alone. */
function one(B: Map<string, unknown>, M: Map<string, unknown>, T: Map<string, unknown>, id: string, mineLater: boolean, mode: How) {
  const b = B.get(id);
  if (!M.has(id)) return B.has(id) && same(T.get(id), b) ? GONE : T.get(id);
  if (!T.has(id)) return B.has(id) && same(M.get(id), b) ? GONE : M.get(id);
  return merge(b, M.get(id), T.get(id), mineLater, mode, true);
}

/** The combined value as stored text, or null when this key isn't one that can be combined. */
export function mergeSaved(key: string, base: string | null, mine: string, theirs: string, mineLater: boolean): string | null {
  const mode = how(key);
  if (!mode) return null;
  try {
    const [b, m, t] = [base === null ? undefined : JSON.parse(base), JSON.parse(mine), JSON.parse(theirs)];
    if (Array.isArray(m) !== Array.isArray(t) || !m || !t || typeof m !== "object" || typeof t !== "object") return null;
    const out = merge(b, m, t, mineLater, mode);
    // Reuse a side's exact text when nothing was added to it, so it isn't sent round again.
    return same(out, t) ? theirs : same(out, m) ? mine : JSON.stringify(out);
  } catch {
    return null;
  }
}
