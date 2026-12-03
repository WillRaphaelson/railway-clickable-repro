import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { basketTotal, buildEvents, forClock, replay, storeClock, traceFor } from "./replay.mjs";

const repro = JSON.parse(readFileSync(new URL("./repro.json", import.meta.url)));
const frozen = new URL("./events.json", import.meta.url);
const events = existsSync(frozen) ? JSON.parse(readFileSync(frozen)) : buildEvents(repro);
const variant = process.env.VARIANT ?? "bug";
const stylesheet = readFileSync(new URL("./preview.css", import.meta.url));
const port = Number(process.env.PORT ?? 3000);
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (cents) => dollars.format(cents / 100);
const utc = (iso) => iso.slice(11, 19) + " UTC";
const trace = traceFor(repro, events);

function scenario(clock, advanced) {
  const input = forClock(repro, events, clock);
  const run = replay(advanced ? input : input.slice(0, -1), variant, repro.zone);
  const sale = run.register.get(repro.sale);
  return { sale, capture: run.processor.get(sale.payment.id) };
}

function renderPreview(clock, advanced) {
  const { sale, capture } = scenario(clock, advanced);
  const completed = sale.status === "paid";
  const registerStatus = completed ? "Paid" : "Awaiting payment";
  const details = completed ? "Receipt ready" : sale.ignoredCapture ? "Capture discarded as older" : "Card authorized";
  const rows = [...sale.lines.values()].map(({ name, cents }) =>
    `<li><span>${name}</span><b>${money(cents)}</b></li>`
  ).join("");
  const consideredAt = capture ? capture.at : sale.payment.at;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Night Market checkout</title><link rel="stylesheet" href="/preview.css"></head><body>
  <main><header><span class="brand"><span aria-hidden="true">✳</span> Night Market</span><span>Lane 06 / Nina, cashier</span></header>
  <div class="inner">
  <form method="get"><div><label for="clock">Clock fixture</label><select name="clock" id="clock" onchange="this.form.submit()">
  <option value="fallback"${clock === "fallback" ? " selected" : ""}>Fall back · Nov 1</option><option value="ordinary"${clock === "ordinary" ? " selected" : ""}>Ordinary night · Oct 25</option></select></div>
  <button type="submit" name="step" value="${advanced ? "0" : "4"}">${advanced ? "Reset payment" : "Advance 4 seconds"}</button></form>
  <section class="clocks" aria-label="Simulated clocks">
  <div><span>Register · Chicago</span><time>${storeClock(consideredAt, repro.zone)}</time></div>
  <div><span>Processor · UTC</span><time>${utc(consideredAt)}</time></div>
  </section>
  <div class="outcome">
    <div class="result ${completed ? "good" : sale.ignoredCapture ? "bad" : "pending"}"><span>REGISTER</span><strong>${registerStatus}</strong><small>${details}</small></div>
    <div class="result ${capture ? "good" : "pending"}"><span>PROCESSOR</span><strong>${capture ? "Captured " + money(capture.cents) : "Authorized " + money(sale.payment.cents)}</strong><small>${capture ? "1 capture · " + utc(capture.at) : "Capture pending"}</small></div>
  </div>
  <section class="receipt" aria-label="Basket"><h1>Basket ${repro.sale}</h1><p>Resumed by Nina · Price approved by Sam</p><ul>${rows}<li class="discount"><span>Linked rewards</span><b>−$2.00</b></li></ul><p class="total"><span>Total</span><strong>${money(basketTotal(sale))}</strong></p></section>
  </div></main></body></html>`;
}

function send(res, content, type = "application/json") {
  res.writeHead(200, { "content-type": type, "cache-control": "no-store" });
  res.end(type === "application/json" ? JSON.stringify(content) : content);
}

const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const clock = url.searchParams.get("clock") === "ordinary" ? "ordinary" : "fallback";
  if (url.pathname === "/health") {
    const { sale, capture } = scenario("fallback", true);
    return send(res, { ok: true, id: repro.id, variant, paid: sale.status === "paid", capture: capture.cents, ...trace });
  }
  if (url.pathname === "/trace.json") return send(res, { ...trace, events });
  if (url.pathname === "/preview.css") return send(res, stylesheet, "text/css");
  if (url.pathname === "/") return send(res, renderPreview(clock, url.searchParams.get("step") === "4"), "text/html; charset=utf-8");
  res.writeHead(404);
  res.end();
});

server.listen(port, "0.0.0.0");
