import assert from "node:assert/strict";
import test from "node:test";
import { closingDay, didIn, lateStory, placeIn, printedLater, sceneFor, waitingFrom } from "@/lib/late";
import type { Block } from "@/lib/plan";
import { recordOf } from "@/lib/record";
import { mend } from "@/lib/shape";

const D = "2026-01-15"; // a Thursday
const N = "2026-01-16";
const b = (id: string, title: string, start: string, end: string, more: Partial<Block> = {}): Block => ({ id, title, start, end, category: "study", date: D, ...more });
const at = (day: number, h: number, m = 0) => new Date(2026, 0, day, h, m);
const yes = () => true;

test("the day closes after its last block, not before", () => {
  const blocks = [b("1", "Torts", "17:00", "19:00")];
  assert.equal(closingDay(at(15, 18, 30), D, blocks, {}, [], yes), null);
  assert.equal(closingDay(at(15, 18, 30), D, blocks, { [D]: ["1"] }, [], yes), D);
  assert.equal(closingDay(at(15, 19), D, blocks, {}, [], yes), D);
  assert.equal(closingDay(at(15, 19), D, blocks, {}, [23 * 60], yes), null, "something is still due tonight");
  assert.equal(closingDay(at(15, 15), D, [], {}, [], yes), null, "afternoon");
  assert.equal(closingDay(at(15, 21), D, [], {}, [], () => false), null, "nothing to tell");
});
test("past midnight it is still last night's paper", () => {
  assert.equal(closingDay(at(16, 1), N, [], {}, [], yes), D);
  assert.equal(closingDay(at(16, 1), N, [b("n", "Night shift", "00:30", "02:00", { date: N })], {}, [], yes), null);
  assert.equal(closingDay(at(16, 4), N, [], {}, [], yes), null);
});
test("what waits: one-off work and the first tasks, never classes, repeats or what is already there", () => {
  const blocks = [b("1", "Problem set", "10:00", "11:30"), b("2", "Torts", "12:00", "13:00", { category: "class" }), b("3", "Gym", "18:00", "19:00", { date: undefined, category: "body" }), b("4", "Memo", "09:00", "10:00", { date: N })];
  const rec = recordOf(D, D, 1200, blocks, [], [], []);
  const tasks = [
    { id: "t1", text: "Call the registrar", done: false, priority: "B" },
    { id: "t2", text: "problem set ", done: false, priority: "A" },
    { id: "t3", text: "Memo", done: false, priority: "A" },
    { id: "t4", text: "Someday", done: false, priority: "C" },
    { id: "t5", text: "Done", done: true, priority: "A" },
  ];
  const w = waitingFrom(rec, blocks, tasks, N);
  assert.deepEqual(w.map((x) => x.title), ["Problem set", "Call the registrar"]);
  const placed = placeIn(w, blocks, N);
  assert.deepEqual(placed.map((p) => [p.start, p.mins]), [[615, 90], [720, 60]]);
  assert.equal(placeIn(w, [b("x", "All day", "08:00", "22:00", { date: N })], N)[0].start, undefined);
});
test("how the day is told", () => {
  const did = [{ title: "Constitutional Law", mins: 180 }, { title: "Push day", mins: 60 }];
  assert.deepEqual(lateStory({ did, left: ["Torts"], next: "Friday", morning: { title: "Moot", start: 600 } }), { headline: "Two done, and Torts can wait until Friday", standfirst: "Constitutional Law took most of the day. Friday starts at 10:00, so you can sleep until 8:00." });
  assert.equal(lateStory({ did, left: [], next: "Friday" }).headline, "Two done, and nothing left over");
  assert.equal(lateStory({ did, left: ["a", "b"], next: "Friday" }).headline, "Two done, and the rest can wait until Friday");
  assert.equal(lateStory({ did: [], left: ["a", "b"], next: "Friday" }).headline, "It can wait until Friday");
  assert.equal(lateStory({ did: [], left: [], next: "Friday" }).headline, "A quiet day, and Friday is a clean page");
  assert.match(lateStory({ did, left: [], next: "Friday", morning: { title: "Moot", start: 480 } }).standfirst, /starts at 8:00 am with Moot/);
});
test("one line for each thing done, and its picture", () => {
  const blocks = [b("1", "Torts", "09:00", "10:00", { category: "class" }), b("2", "torts", "11:00", "12:00", { category: "class" }), b("3", "Run", "13:00", "13:30", { category: "body" })];
  const did = didIn(recordOf(D, N, 0, blocks, ["1", "2", "3"], [], []), [{ id: "x", kind: "task", title: "Call" }]);
  assert.deepEqual(did.map((d) => [d.title, d.mins]), [["Torts", 120], ["Run", 30], ["Call", 0]]);
  assert.equal(sceneFor(did), "court");
  assert.equal(printedLater(did)!.headline, "Torts, and two more");
  assert.equal(printedLater([]), null);
});
test("a damaged issue is mended, not lost", () => {
  const got = mend("issues", { [D]: { headline: 4, did: "x", line: "Kept" }, [N]: null }, {}) as Record<string, { headline: string; did: string[]; line: string }>;
  assert.equal(got[D].line, "Kept");
  assert.deepEqual(got[D].did, []);
  assert.equal(N in got, false);
});
