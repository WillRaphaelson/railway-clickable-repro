import { createHash } from "node:crypto";

const catalog = [
  { sku: "chicken", name: "Roasted chicken", cents: 1449 },
  { sku: "rice", name: "Jasmine rice", cents: 679 },
  { sku: "milk", name: "Whole milk", cents: 429 },
  { sku: "apples", name: "Honeycrisp apples", cents: 539 },
  { sku: "detergent", name: "Laundry detergent", cents: 1590 },
];

export function buildEvents(repro) {
  const events = [{ type: "sign-in", actor: "Nina", role: "cashier" }];
  for (let n = 1; n <= repro.previousSales; n++) {
    const sale = "background-" + n;
    const payment = "capture-" + n;
    const product = catalog[(n - 1) % catalog.length];
    events.push(
      { type: "open", sale },
      { type: "scan", sale, ...product, line: "line-1" },
      { type: "authorize", sale, payment, at: "2026-11-01T03:00:00.000Z" },
      { type: "capture", sale, payment, at: "2026-11-01T03:00:04.000Z", cents: product.cents },
    );
  }
  const { sale, clocks } = repro;
  const focus = [
    { type: "open" },
    ...catalog.map((product) => ({ type: "scan", ...product, line: product.sku })),
    { type: "scan", ...catalog[2], line: "duplicate" },
    { type: "suspend" },
    { type: "resume" },
    { type: "remove", line: "duplicate" },
    { type: "link-loyalty", account: "old-account" },
    { type: "unlink-loyalty" },
    { type: "link-loyalty", account: "current-account" },
    { type: "request-price", line: "chicken", cents: 1249 },
    { type: "sign-in", actor: "Sam", role: "manager" },
    { type: "approve-price" },
    { type: "sign-in", actor: "Nina", role: "cashier" },
    { type: "authorize", payment: "pay-nm-0261", at: clocks.fallback.terminalAt },
    { type: "capture", payment: "pay-nm-0261", at: clocks.fallback.processorAt, cents: 4286 },
  ];
  return events.concat(focus.map((event) => ({ ...event, sale })));
}

export function storeClock(at, zone) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23", timeZoneName: "short",
  }).format(new Date(at));
}

function localTimeKey(at, zone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit",
    minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(at));
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return fields.year + fields.month + fields.day + fields.hour + fields.minute + fields.second;
}

function requiresRole(session, role) {
  if (session?.role !== role) throw new Error(role + " sign-in required");
}

export function basketTotal(sale) {
  let total = 0;
  for (const line of sale.lines.values()) total += line.cents;
  return total - (sale.loyalty === "current-account" ? 200 : 0);
}

export function replay(events, variant, zone) {
  const register = new Map();
  const processor = new Map();
  let session;

  for (const event of events) {
    if (event.type === "sign-in") {
      session = { actor: event.actor, role: event.role };
      continue;
    }
    if (event.type === "open") {
      requiresRole(session, "cashier");
      register.set(event.sale, { lines: new Map(), status: "open", resumed: false });
      continue;
    }

    const sale = register.get(event.sale);
    if (!sale) throw new Error("Sale not open");
    switch (event.type) {
      case "scan":
        requiresRole(session, "cashier");
        sale.lines.set(event.line, { name: event.name, cents: event.cents });
        break;
      case "suspend":
        requiresRole(session, "cashier");
        sale.status = "suspended";
        break;
      case "resume":
        requiresRole(session, "cashier");
        if (sale.status !== "suspended") throw new Error("Sale must be suspended to resume");
        sale.status = "open";
        sale.resumed = true;
        break;
      case "remove":
        requiresRole(session, "cashier");
        sale.lines.delete(event.line);
        break;
      case "link-loyalty":
        requiresRole(session, "cashier");
        if (sale.loyalty) throw new Error("Unlink the existing loyalty account first");
        sale.loyalty = event.account;
        break;
      case "unlink-loyalty":
        requiresRole(session, "cashier");
        delete sale.loyalty;
        break;
      case "request-price":
        requiresRole(session, "cashier");
        sale.override = { line: event.line, cents: event.cents };
        break;
      case "approve-price":
        requiresRole(session, "manager");
        if (!sale.override) throw new Error("A price override must be requested");
        sale.lines.get(sale.override.line).cents = sale.override.cents;
        sale.approvedBy = session.actor;
        break;
      case "authorize":
        requiresRole(session, "cashier");
        if (sale.status !== "open") throw new Error("Sale must be open to authorize");
        if (sale.override && !sale.approvedBy) throw new Error("Manager approval required");
        sale.payment = { id: event.payment, at: event.at, cents: basketTotal(sale) };
        sale.status = "awaiting-capture";
        break;
      case "capture": {
        const charge = sale.payment;
        if (event.payment !== charge?.id || event.cents !== charge.cents) {
          throw new Error("Capture does not match the authorized payment");
        }
        if (processor.has(event.payment)) break;
        processor.set(event.payment, { at: event.at, cents: event.cents });
        if (sale.resumed && sale.approvedBy) {
          const older = variant === "bug"
            ? localTimeKey(event.at, zone) < localTimeKey(charge.at, zone)
            : Date.parse(event.at) < Date.parse(charge.at);
          if (older) {
            sale.ignoredCapture = true;
            break;
          }
        }
        sale.status = "paid";
        break;
      }
      default:
        throw new Error("Unknown replay action: " + event.type);
    }
  }
  return { register, processor };
}

export function forClock(repro, events, clock) {
  if (clock === "fallback") return events;
  const { terminalAt, processorAt } = repro.clocks[clock];
  return events.map((event) => {
    if (event.sale !== repro.sale) return event;
    if (event.type === "authorize") return { ...event, at: terminalAt };
    if (event.type === "capture") return { ...event, at: processorAt };
    return event;
  });
}

export function traceFor(repro, events) {
  return {
    steps: events.length,
    fingerprint: createHash("sha256").update(JSON.stringify(events)).digest("hex"),
    previousSales: repro.previousSales,
  };
}
