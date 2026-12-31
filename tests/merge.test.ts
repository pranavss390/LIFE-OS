import assert from "node:assert/strict";
import test from "node:test";
import { mergeSaved } from "@/lib/merge";

const J = JSON.stringify;
const both = (key: string, base: unknown, mine: unknown, theirs: unknown, mineLater = true) => {
  const out = mergeSaved(`lifeos:${key}`, base === undefined ? null : J(base), J(mine), J(theirs), mineLater);
  return out === null ? null : JSON.parse(out);
};
const task = (id: string, more = {}) => ({ id, text: id, priority: "A", done: false, ...more });

test("items added on each side are both kept", () => {
  const out = both("tasks", [task("a")], [task("m"), task("a")], [task("t"), task("a")]);
  assert.deepEqual(out.map((x: { id: string }) => x.id).sort(), ["a", "m", "t"]);
});

test("a deletion on one side stays deleted", () => {
  assert.deepEqual(both("tasks", [task("a"), task("b")], [task("b")], [task("a"), task("b"), task("c")]), [task("b"), task("c")]);
  assert.deepEqual(both("tasks", [task("a"), task("b")], [task("a"), task("b"), task("c")], [task("b")]), [task("b"), task("c")]);
});

test("an item edited on one side survives being deleted on the other", () => {
  assert.deepEqual(both("tasks", [task("a")], [], [task("a", { text: "edited" })]), [task("a", { text: "edited" })]);
});

test("different fields of one task are combined; the same field takes the later edit", () => {
  assert.deepEqual(both("tasks", [task("a")], [task("a", { done: true })], [task("a", { text: "new" })]), [task("a", { done: true, text: "new" })]);
  const mine = [task("a", { text: "mine" })];
  const theirs = [task("a", { text: "theirs" })];
  assert.deepEqual(both("tasks", [task("a")], mine, theirs, true), mine);
  assert.deepEqual(both("tasks", [task("a")], mine, theirs, false), theirs);
});

test("a schedule block is never a mix of two edits", () => {
  const b = { id: "x", start: "09:00", end: "10:00" };
  assert.deepEqual(both("schedule", [b], [{ ...b, start: "09:30" }], [{ ...b, end: "09:15" }], true), [{ ...b, start: "09:30" }]);
});

test("a journal day keeps the morning from one device and the evening from the other", () => {
  const day = { morning: "", evening: "", gratitude: "" };
  assert.deepEqual(both("journal", { d: day }, { d: { ...day, evening: "E" } }, { d: { ...day, morning: "M" } }), { d: { morning: "M", evening: "E", gratitude: "" } });
  assert.deepEqual(both("journal", undefined, { a: { ...day, morning: "1" } }, { b: { ...day, morning: "2" } }), { a: { ...day, morning: "1" }, b: { ...day, morning: "2" } });
});

test("a day begun on both devices at once keeps what each one filled in", () => {
  const day = { morning: "", evening: "", gratitude: "" };
  for (const later of [true, false]) assert.deepEqual(both("journal", {}, { d: { ...day, evening: "E" } }, { d: { ...day, morning: "M" } }, later), { d: { morning: "M", evening: "E", gratitude: "" } });
});

test("ticks are combined both ways", () => {
  assert.deepEqual(both("habit-checks", { d: ["x"] }, { d: [] }, { d: ["x", "y"] }), { d: ["y"] });
});

test("session counts never go down", () => {
  assert.deepEqual(both("pomodoro-log", { d: 1 }, { d: 2 }, { d: 4 }), { d: 4 });
});

test("settings, note pages and mismatched values are left to the later copy", () => {
  assert.equal(mergeSaved("lifeos:theme", null, '"a"', '"b"', true), null);
  assert.equal(mergeSaved("lifeos:notes-doc:1", null, "{}", '{"type":"doc"}', true), null);
  assert.equal(mergeSaved("lifeos:tasks", null, "not json", "[]", true), null);
  assert.equal(mergeSaved("lifeos:tasks", null, "[]", "{}", true), null);
});

test("one journal box written in on two devices keeps both texts", () => {
  const box = (evening: string) => JSON.stringify({ "2026-12-31": { morning: "", evening, gratitude: "" } });
  const out = JSON.parse(mergeSaved("lifeos:journal", box("Good day."), box("Good day. Moot went well."), box("Good day. Called home."), true)!);
  assert.equal(out["2026-12-31"].evening, "Good day. Called home.\n\nMoot went well.");
  const grown = JSON.parse(mergeSaved("lifeos:journal", box("Good"), box("Good day"), box("Good day, long"), true)!);
  assert.equal(grown["2026-12-31"].evening, "Good day, long");
});
