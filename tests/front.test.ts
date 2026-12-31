import assert from "node:assert/strict";
import test from "node:test";
import { holdIn, leadStory, bestGap, stretches, type FrontDate } from "@/lib/front";
import type { Block } from "@/lib/plan";

const b = (id: string, start: string, end: string, title: string, category: Block["category"] = "class"): Block => ({ id, start, end, title, category });
const DAY = [b("1", "09:00", "09:50", "Indian Politics"), b("2", "10:00", "10:50", "Indian Politics"), b("3", "11:25", "12:15", "Law of Evidence"), b("4", "12:25", "13:15", "Law of Evidence"), b("5", "17:10", "18:00", "Constitutional Law II"), b("6", "18:10", "19:00", "Constitutional Law II")];
const paper: FrontDate = { id: "p", kind: "submission", title: "Term paper", start: "2026-12-24", end: "2026-12-31", time: "23:59" };
const story = (now: number, more: Partial<Parameters<typeof leadStory>[0]> = {}, day = DAY) => leadStory({ now, today: "2026-12-31", tomorrow: "2027-01-01", day: stretches(day, new Set(), now), dates: [], courses: [], target: 75, tasks: [], focus: 25, ...more });
const NOON = 12 * 60 + 12;

test("back-to-back sittings of one class become one", () => {
  const s = stretches(DAY, new Set(), NOON);
  assert.deepEqual(s.map((x) => [x.title, x.start, x.end, x.past, x.now]), [["Indian Politics", 540, 650, true, false], ["Law of Evidence", 685, 795, false, true], ["Constitutional Law II", 1030, 1140, false, false]]);
});

test("a paper due tonight leads, and offers the longest gap", () => {
  const s = story(NOON, { dates: [paper] });
  assert.equal(s.headline, "Term paper closes at 11:59 tonight");
  assert.equal(s.standfirst, "Law of Evidence ends at 1:15. Nothing is booked after that until 5:10, your best free stretch today.");
  assert.deepEqual(s.actions[0].hold, { title: "Term paper", start: 810, end: 1020 });
});

test("once held, it says so and does not offer again", () => {
  const s = story(NOON, { dates: [paper] }, [...DAY, b("7", "13:30", "17:00", "Term paper", "study")]);
  assert.match(s.standfirst, /set aside 1:30 to 5:00/);
  assert.ok(!s.actions.some((a) => a.hold));
});

test("a deadline that has passed today no longer leads", () => {
  assert.equal(story(NOON, { dates: [{ ...paper, time: "10:00" }] }).kind, "now");
});

test("a course under the rule leads only while it still meets today", () => {
  const courses = [{ key: "constitutional law ii", name: "Constitutional Law II", pct: 70.4, needed: 5 }];
  assert.equal(story(NOON, { courses }).headline, "Go to Constitutional Law II at 5:10");
  assert.equal(story(19 * 60 + 30, { courses }).kind, "done");
});

test("quiet days", () => {
  assert.equal(story(NOON).headline, "Law of Evidence until 1:15");
  assert.equal(story(14 * 60, { tasks: [{ text: "Read chapter 4.", done: false, priority: "A" }] }).standfirst, "You are free for 3 h 10 min. Read chapter 4 is at the top of your list.");
  assert.equal(story(NOON, {}, []).kind, "blank");
  assert.equal(story(19 * 60 + 30, { dates: [{ ...paper, end: "2027-01-01" }] }).headline, "Term paper closes tomorrow");
});

test("overlapping blocks and late nights leave no false gap", () => {
  const s = stretches([b("1", "13:00", "18:00", "Moot"), b("2", "14:00", "15:00", "Call")], new Set(), 780);
  assert.deepEqual(bestGap(s, 780), { start: 1080, end: 1380, before: false });
  assert.equal(bestGap([], 22 * 60 + 40), null);
  assert.equal(holdIn({ start: 600, end: 640, before: true }, "x"), null);
});
