import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { basketTotal, buildEvents, forClock, replay, storeClock, traceFor } from "./fixture/replay.mjs";

const repro = JSON.parse(readFileSync(new URL("./fixture/repro.json", import.meta.url)));
const events = buildEvents(repro);
const run = (actions = events, variant = "bug") => replay(actions, variant, repro.zone);
const sale = (result) => result.register.get(repro.sale);
const omitFocal = (type) => events.filter((event) => event.type !== type || event.sale !== repro.sale);
const charge = (result) => result.processor.get(sale(result).payment.id);

test("the same 1,044 actions replay 256 earlier sales and the disputed checkout", () => {
  const trace = traceFor(repro, events);
  assert.equal(trace.steps, 1044);
  assert.equal(traceFor(repro, buildEvents(repro)).fingerprint, trace.fingerprint);
  assert.equal(run().register.size, 257);
  assert.equal([...run().register.values()].filter((row) => row.status === "paid").length, 256);
});

test("the earlier scan, manager override and corrected loyalty account affect the total", () => {
  const restored = sale(run());
  assert.equal(restored.lines.size, 5);
  assert.equal(restored.lines.get("chicken").cents, 1249);
  assert.equal(restored.loyalty, "current-account");
  assert.equal(restored.approvedBy, "Sam");
  assert.equal(basketTotal(restored), 4286);
});

test("the cashier cannot approve a price override", () => {
  const noManager = events.filter(({ actor }) => actor !== "Sam");
  assert.throws(() => run(noManager), /manager sign-in required/);
});

test("the affected clock comparison loses a capture while the processor has charged once", () => {
  const affected = run();
  assert.equal(sale(affected).status, "awaiting-capture");
  assert.equal(sale(affected).ignoredCapture, true);
  assert.equal(charge(affected).cents, 4286);
  const duplicate = run([...events, events.at(-1)]);
  assert.equal(duplicate.processor.size, 257);
});

test("the patched checkout and processor agree on the same capture", () => {
  const fixed = run(events, "fix");
  assert.equal(sale(fixed).status, "paid");
  assert.deepEqual(charge(fixed), charge(run()));
});

test("the affected build succeeds on an ordinary night", () => {
  assert.equal(sale(run(forClock(repro, events, "ordinary"))).status, "paid");
});

test("moving only the authorization past the clock change fixes the affected checkout", () => {
  const later = events.map((event) => event.sale === repro.sale && event.type === "authorize"
    ? { ...event, at: "2026-11-01T07:00:00.000Z" }
    : event);
  const control = run(later);
  assert.equal(sale(control).status, "paid");
  assert.deepEqual(charge(control), charge(run()));
});

test("the affected build succeeds when the basket was never suspended and resumed", () => {
  const direct = omitFocal("suspend").filter(({ type }) => type !== "resume");
  assert.equal(sale(run(direct)).status, "paid");
});

test("the ordinary price and manager override follow different completion paths", () => {
  const unmodified = events
    .filter(({ type }) => type !== "request-price" && type !== "approve-price")
    .map((event) => event.type === "capture" && event.sale === repro.sale ? { ...event, cents: 4486 } : event);
  assert.equal(sale(run(unmodified)).status, "paid");
});

test("the terminal repeats the hour while the independent processor clock advances", () => {
  const { terminalAt, processorAt } = repro.clocks.fallback;
  assert.equal(Date.parse(processorAt) - Date.parse(terminalAt), 4000);
  assert.equal(storeClock(terminalAt, repro.zone), "01:59:58 CDT");
  assert.equal(storeClock(processorAt, repro.zone), "01:00:02 CST");
});
