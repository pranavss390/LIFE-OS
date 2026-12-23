import assert from "node:assert/strict";
import test from "node:test";
import { parseBlock } from "@/lib/quickBlock";

const read = (text: string) => parseBlock(text, "2026-12-23", 8 * 60, "2026-12-23");

test("a time past midnight is read, and marked as cut short", () => {
  for (const text of ["Sleep 11pm-7am", "Sleep 23:00-7:00", "Sleep 11pm to 7am"]) {
    const b = read(text);
    assert.equal(b.title, "Sleep", text);
    assert.equal(b.start, 23 * 60, text);
    assert.equal(b.mins, 8 * 60, text);
    assert.equal(b.overnight, true, text);
  }
});

test("ordinary times are unchanged", () => {
  const cases: [string, string, number, number][] = [
    ["Gym 6-7pm", "Gym", 18 * 60, 60],
    ["Lecture 9-10:30", "Lecture", 9 * 60, 90],
    ["Lunch 11-1pm", "Lunch", 11 * 60, 120],
    ["Party 10pm-12am", "Party", 22 * 60, 120],
  ];
  for (const [text, title, start, mins] of cases) {
    const b = read(text);
    assert.deepEqual([b.title, b.start, b.mins, b.overnight], [title, start, mins, undefined], text);
  }
  assert.equal(read("Read chapters 3-5").start, undefined);
});

test("a range that runs backwards for most of a day is not taken as overnight", () => {
  assert.equal(read("Call 5pm-3pm").overnight, undefined);
});
