import assert from "node:assert/strict";
import test from "node:test";
import { healthLead, mindLead, shortTerm, studiesLead } from "@/lib/desk";

test("term names shorten, and unusual ones stay as typed", () => {
  assert.equal(shortTerm("AY 2026 - 27, 2nd Trimester"), "AY 26-27, Trim II");
  assert.equal(shortTerm("AY 2025-26, third semester"), "AY 25-26, Sem III");
  assert.equal(shortTerm("Trimester II"), "Trimester II");
  assert.equal(shortTerm("Monsoon 2026"), "Monsoon 2026");
});

const studies = { today: "2026-12-31", tomorrow: "2027-01-01", courses: [], target: 75, on: null, next: null, toBrief: [], cards: 0 };
const course = (name: string, pct: number | null, needed: number) => ({ name, pct, needed });

test("an exam this week leads Studies, even over low attendance", () => {
  const low = [course("Torts", 60, 3)];
  assert.equal(studiesLead({ ...studies, courses: low, exam: { title: "Evidence", days: 1 } }).headline, "Evidence is tomorrow");
  assert.equal(studiesLead({ ...studies, courses: low, exam: { title: "Evidence", days: 8 } }).headline, "Go to the next three Torts classes");
});

test("a course that cannot recover says so", () => {
  const s = studiesLead({ ...studies, courses: [course("Torts", 40, Infinity), course("Evidence", 90, 0)] });
  assert.equal(s.headline, "Torts can no longer reach 75%");
  assert.match(s.standfirst, /Every other course is safe/);
});

test("an empty account is told where to start", () => {
  assert.equal(studiesLead(studies).headline, "Set up your courses once");
  assert.equal(healthLead({ split: "Push", done: [], recipes: 0 }).headline, "Push today");
  assert.equal(healthLead({ split: "Rest", done: [], recipes: 0 }).headline, "Rest today");
});

test("Mind never claims a page is written when it is not", () => {
  const mind = { hour: 12, sat: 10, minutes: 10, morning: true, evening: false, days: 1 };
  assert.match(mindLead(mind).standfirst, /^This morning's page is written/);
  assert.match(mindLead({ ...mind, evening: true, hour: 20 }).standfirst, /^The page is written/);
  assert.match(mindLead({ ...mind, morning: false, hour: 16 }).standfirst, /^The journal is open/);
  assert.equal(mindLead({ ...mind, evening: false, hour: 20 }).headline, "Look back on the day");
});
