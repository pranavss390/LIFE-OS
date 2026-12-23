import assert from "node:assert/strict";
import test from "node:test";
import { courseStats, exact, mustAttendOf, spare, toRecover } from "@/lib/classes";

const TARGETS = [50, 66.67, 75, 80, 85];
const enough = (attended: number, held: number, target: number) => attended >= (target / 100) * held - 1e-9;

/** Every record of up to 40 classes, against every target. */
function eachRecord(check: (held: number, attended: number, target: number) => void) {
  for (const target of TARGETS) for (let held = 1; held <= 40; held++) for (let attended = 0; attended <= held; attended++) check(held, attended, target);
}

test("classes you can miss matches counting them one at a time", () => {
  eachRecord((held, attended, target) => {
    if (!enough(attended, held, target)) return;
    let n = 0;
    while (enough(attended, held + n + 1, target)) n++;
    assert.equal(spare(held, attended, target / 100), n, `${attended}/${held} at ${target}%`);
  });
});

test("classes in a row to recover matches counting them one at a time", () => {
  eachRecord((held, attended, target) => {
    let n = 0;
    while (!enough(attended + n, held + n, target)) n++;
    assert.equal(toRecover(held, attended, target / 100), n, `${attended}/${held} at ${target}%`);
  });
});

test("classes to attend out of those left matches counting them one at a time", () => {
  for (const left of [0, 5, 20])
    eachRecord((held, attended, target) => {
      let n = 0;
      while (!enough(attended + n, held + left, target)) n++;
      assert.equal(mustAttendOf(left, held, attended, target / 100), n, `${attended}/${held}, ${left} left, at ${target}%`);
    });
});

test("no classes held shows a dash, and percentages keep two decimals", () => {
  const stats = courseStats({
    classes: [],
    base: { none: { name: "None", held: 0, attended: 0, asOf: "2026-12-01" }, some: { name: "Some", held: 3, attended: 2, asOf: "2026-12-01" } },
    lessons: new Map(),
    target: 75,
    from: "2026-11-01",
    now: new Date("2026-12-23T10:00:00"),
  });
  const by = Object.fromEntries(stats.map((s) => [s.name, s]));
  assert.equal(by.None.pct, null);
  assert.equal(exact(by.None.pct), "—");
  assert.equal(exact(by.Some.pct), "66.67%");
  assert.equal(by.Some.needed, 1);
});
