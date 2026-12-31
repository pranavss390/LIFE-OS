import assert from "node:assert/strict";
import test from "node:test";
import { mend, readSaved, saveRaw } from "@/lib/shape";

const map = new Map<string, string>();
let full = false;
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error("full");
      map.set(k, v);
    },
    removeItem: (k: string) => map.delete(k),
  },
  window: new EventTarget(),
});

test("sound entries come back as the very same value", () => {
  const tasks = [{ id: "a", text: "Brief", priority: "A", done: false }];
  assert.equal(mend("tasks", tasks, []), tasks);
  const blocks = [{ id: "b", start: "09:00", end: "10:00", title: "Torts", category: "study", days: [1], kind: "class", place: "" }];
  assert.equal(mend("schedule", blocks, []), blocks);
  const day = { "2026-12-31": { morning: "x", evening: "", gratitude: "" } };
  assert.equal(mend("journal", day, {}), day);
  const log = { "2026-12-31": { date: "2026-12-31", split: "Push", exercises: [{ id: "e", name: "Bench", sets: 3, reps: 5, weight: 60 }] } };
  assert.equal(mend("workout-sessions", log, {}), log);
  const metrics = [{ date: "2026-12-31", weight: 70 }];
  assert.equal(mend("metrics", metrics, []), metrics);
});

test("an item keeps what it has and gets plain defaults for the rest", () => {
  assert.deepEqual(mend("tasks", [{ id: "a", text: "Brief" }], []), [{ id: "a", text: "Brief", priority: "B", done: false }]);
  assert.deepEqual(mend("schedule", [{ id: "x", title: "A" }, { id: "y", start: "9:00", end: "10:00" }], []), [{ id: "y", start: "9:00", end: "10:00", title: "Untitled", category: "study" }]);
});

test("the wrong kind of thing falls back to the start value", () => {
  for (const bad of [null, "x", 4, {}]) assert.deepEqual(mend("reading", bad, []), []);
  assert.deepEqual(mend("habit-checks", { a: ["1"], b: 4 }, {}), { a: ["1"] });
  assert.equal(mend("hydration-target", "eight", 8), 8);
  assert.equal(mend("term", { name: 4 }, null), null);
});

test("two items under one id are not both shown", () => {
  assert.equal(mend<unknown[]>("habits", [{ id: "a", name: "Read" }, { id: "a", name: "Run" }], []).length, 1);
});

test("damaged text is set aside once before it can be written over", () => {
  assert.deepEqual(readSaved("tasks", '[{"id":"a","text":"Br', []), []);
  assert.equal(map.get("lifeos-damaged:tasks"), '[{"id":"a","text":"Br');
  readSaved("tasks", "[4]", []);
  assert.equal(map.get("lifeos-damaged:tasks"), '[{"id":"a","text":"Br');
});

test("a full device is reported, and cleared once saving works again", () => {
  const seen: number[] = [];
  window.addEventListener("lifeos-full", (e) => seen.push((e as CustomEvent<number>).detail));
  full = true;
  assert.equal(saveRaw("lifeos:tasks", "[]"), false);
  full = false;
  assert.equal(saveRaw("lifeos:tasks", "[]"), true);
  assert.deepEqual(seen, [1, 0]);
});
