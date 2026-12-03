import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { explore } from "./fixture/explore.mjs";

const repro = JSON.parse(readFileSync(new URL("./fixture/repro.json", import.meta.url)));

test("the sweep finds only resumed, manager-approved baskets crossing fall-back", () => {
  const { cases, summary } = explore(repro);
  assert.deepEqual(summary, { variants: 192, affectedMismatches: 12, patchedMismatches: 0 });
  for (const { state, affected, patched } of cases) {
    assert.equal(affected.captured, patched.captured);
    assert.ok(affected.captured > 0);
    assert.equal(patched.registerPaid, true);
    assert.equal(affected.registerPaid, !(
      state.basket === "resumed" && state.price === "manager" && state.clock === "fallback"
    ));
  }
});
