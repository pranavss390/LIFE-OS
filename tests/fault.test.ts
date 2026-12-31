import assert from "node:assert/strict";
import test from "node:test";
import { faultOf, readFault } from "@/lib/fault";

const err = (message: string, stack: string) => Object.assign(new TypeError(message), { stack });

test("a report holds the place, never the words", () => {
  const f = faultOf(err("my secret diary", "TypeError: my secret diary\n at x (https://sepra.in/_next/static/chunks/12-ab.js:1:200)\n at https://sepra.in/_next/static/chunks/app/page-1f.js:2:3"), "#mind-journal");
  assert.deepEqual(f, { kind: "TypeError", at: ["12-ab.js:1:200", "page-1f.js:2:3"], section: "mind-journal" });
  assert.ok(!JSON.stringify(f).includes("secret"));
  assert.deepEqual(readFault(JSON.stringify(f)), f);
});
test("codes in the address are dropped, and faults that are not ours are ignored", () => {
  assert.equal(faultOf(err("x", "at https://sepra.in/_next/static/chunks/1.js:1:2"), "#redeem=LOS-ABCD-EFGH")!.section, "");
  assert.equal(faultOf(err("x", "at chrome-extension://abc/inject.js:1:2"), ""), null);
  assert.equal(faultOf("just text", ""), null);
});
test("the server refuses anything else", () => {
  for (const bad of ["", "{}", '{"kind":"a b","at":["1.js:1:2"],"section":""}', '{"kind":"Error","at":["hello"],"section":""}', '{"kind":"Error","at":["1.js:1:2"],"section":"Dear diary"}', '{"kind":"Error","at":[],"section":""}']) assert.equal(readFault(bad), null, bad);
});
