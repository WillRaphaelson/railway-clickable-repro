import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { reportOutcome } from "./fixture/schedule.mjs";

const repro = JSON.parse(readFileSync(new URL("./fixture/repro.json", import.meta.url)));

test("the reported handoff disappears on the affected build", () => {
  const state = reportOutcome(repro, "bug");
  assert.equal(state.present, false);
  assert.equal(state.entries.length, 2);
});

test("the patch puts the handoff back on the same local day", () => {
  const state = reportOutcome(repro, "fix");
  assert.equal(state.present, true);
  assert.equal(state.entries.length, 3);
});

test("January 15 in UTC does not include the event in either build", () => {
  assert.equal(reportOutcome(repro, "bug", "UTC").present, false);
  assert.equal(reportOutcome(repro, "fix", "UTC").present, false);
});

test("the affected build shows the same record on Friday in UTC", () => {
  const state = reportOutcome(repro, "bug", "UTC", "2026-01-16");
  assert.deepEqual(state.entries.map(({ id }) => id), ["closeout"]);
});
