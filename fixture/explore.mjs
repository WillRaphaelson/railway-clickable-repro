import { buildEvents, replay } from "./replay.mjs";

export const axes = [
  { key: "basket", label: "Basket history", choices: [
    { id: "open", label: "Stayed open" }, { id: "resumed", label: "Suspended and resumed" },
  ] },
  { key: "price", label: "Price approval", choices: [
    { id: "shelf", label: "Ordinary pricing" }, { id: "manager", label: "Manager override" },
  ] },
  { key: "clock", label: "Clock timing", choices: [
    { id: "ordinary", label: "Ordinary night" }, { id: "before", label: "Before the shift" },
    { id: "fallback", label: "Crossed fall-back" }, { id: "after", label: "After the shift" },
  ] },
  { key: "rewards", label: "Rewards account", choices: [
    { id: "unlinked", label: "No account" }, { id: "current", label: "Account relinked" },
    { id: "old", label: "Original account" },
  ] },
  { key: "item", label: "Duplicate item", choices: [
    { id: "removed", label: "Duplicate removed" }, { id: "kept", label: "Duplicate kept" },
  ] },
  { key: "delivery", label: "Capture delivery", choices: [
    { id: "once", label: "Delivered once" }, { id: "retry", label: "Retried" },
  ] },
];

const priceActions = new Set(["request-price", "approve-price"]);
const basketActions = new Set(["suspend", "resume"]);
const rewardActions = new Set(["link-loyalty", "unlink-loyalty"]);

function include(event, state) {
  if (state.basket === "open" && basketActions.has(event.type)) return false;
  if (state.price === "shelf" && (priceActions.has(event.type) || event.actor === "Sam")) return false;
  if (state.item === "kept" && event.type === "remove") return false;
  if (!rewardActions.has(event.type) || state.rewards === "current") return true;
  return state.rewards === "old" && event.account === "old-account";
}

function withTiming(repro, state) {
  return {
    ...repro.clocks,
    before: { terminalAt: "2026-11-01T06:59:54.000Z", processorAt: "2026-11-01T06:59:58.000Z" },
    after: { terminalAt: "2026-11-01T07:00:00.000Z", processorAt: "2026-11-01T07:00:04.000Z" },
  }[state.clock];
}

function pathsThrough(axes) {
  return axes.reduce((paths, { key, choices }) =>
    paths.flatMap((path) => choices.map(({ id }) => ({ ...path, [key]: id }))), [{}]);
}

function evaluate(events, repro, variant) {
  const { register, processor } = replay(events, variant, repro.zone);
  const receipt = register.get(repro.sale);
  const captured = processor.get(receipt.payment.id)?.cents ?? 0;
  return { captured, registerPaid: receipt.status === "paid" };
}

export function explore(repro) {
  const events = buildEvents(repro);
  const begin = events.findIndex(({ sale }) => sale === repro.sale);
  const earlier = events.slice(0, begin);
  const focus = events.slice(begin, -1);
  const cases = pathsThrough(axes).map((state) => {
    const timing = withTiming(repro, state);
    const setup = focus.filter((event) => include(event, state)).map((event) =>
      event.type === "authorize" ? { ...event, at: timing.terminalAt } : event);
    const authorized = [...earlier, ...setup];
    const sale = replay(authorized, "bug", repro.zone).register.get(repro.sale);
    const capture = { ...events.at(-1), at: timing.processorAt, cents: sale.payment.cents };
    const finalEvents = [...authorized, capture];
    if (state.delivery === "retry") finalEvents.push(capture);
    const affected = evaluate(finalEvents, repro, "bug");
    const patched = evaluate(finalEvents, repro, "fix");

    return { state, affected, patched, actions: finalEvents.length };
  });
  const paymentsDisagree = (outcome) => outcome.captured > 0 && !outcome.registerPaid;
  return {
    axes,
    cases,
    summary: {
      variants: cases.length,
      affectedMismatches: cases.filter(({ affected }) => paymentsDisagree(affected)).length,
      patchedMismatches: cases.filter(({ patched }) => paymentsDisagree(patched)).length,
    },
  };
}
