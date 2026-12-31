import assert from "node:assert/strict";
import test from "node:test";
import { readLine, sayLine, spell, stripLine } from "@/lib/firstLine";

const at = (h: number, m = 0) => new Date(2026, 0, 6, h, m); // a Tuesday
const say = (text: string, now: Date) => sayLine(readLine(text, now), now);

test("a time later today: how long until then", () => {
  assert.equal(say("Moot court at 3", at(8, 20)), "You are free until then. That is 6 hours 40 minutes.");
  assert.equal(stripLine(readLine("Moot court at 3", at(8, 20)), at(8, 20))[0].start, 15 * 60);
});
test("on now, gone, and other days", () => {
  assert.match(say("Lunch 1-2pm", at(13, 30)), /on now, until 2:00/);
  assert.match(say("Lunch 1-2pm", at(18)), /has gone today/);
  assert.match(say("Class at 10 tomorrow", at(20)), /That is tomorrow, at 10:00 am/);
  assert.match(say("Exam on 20 jan at 9am", at(20)), /Tuesday 20 January/);
  assert.deepEqual(stripLine(readLine("Class at 10 tomorrow", at(20)), at(20)), []);
  assert.match(say("Gym every Mon and Wed at 6pm", at(9)), /Every Monday and Wednesday at 6:00 pm/);
});
test("no time, and nothing at all", () => {
  assert.match(say("Call the registrar", at(9)), /top of your list\. /);
  assert.equal(readLine("   ", at(9)), null);
  assert.match(say("", at(9)), /A class, an errand/);
});
test("spelling out a wait", () => {
  assert.equal(spell(61), "1 hour 1 minute");
  assert.equal(spell(120), "2 hours");
});
