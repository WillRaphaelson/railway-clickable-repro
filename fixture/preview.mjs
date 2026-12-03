import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { reportOutcome } from "./schedule.mjs";

const repro = JSON.parse(readFileSync(new URL("./repro.json", import.meta.url)));
const variant = process.env.VARIANT ?? "bug";
const stylesheet = readFileSync(new URL("./preview.css", import.meta.url));
const zones = ["America/Los_Angeles", "UTC"];
const dates = new Map([["2026-01-15", "Thursday, Jan 15"], ["2026-01-16", "Friday, Jan 16"]]);
const port = Number(process.env.PORT ?? 3000);

export function renderPreview(repro, variant, zone, date) {
  const { entries, present } = reportOutcome(repro, variant, zone, date);
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hour: "numeric", minute: "2-digit",
  });
  const rows = entries.map(({ at, title, place, id }) =>
    `<li class="${id === repro.expectedId ? "target" : ""}"><time>${time.format(new Date(at))}</time><strong>${title}</strong><span>${place}</span></li>`
  ).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Daybook schedule</title><link rel="stylesheet" href="/preview.css"></head><body>
  <main><header><span class="brand"><span aria-hidden="true">▦</span> Daybook</span><span>Shift schedule</span></header>
  <div class="inner"><p class="date">JANUARY 2026</p><h1>${dates.get(date)}</h1>
  <form><label for="date">Day</label><select name="date" id="date" onchange="this.form.submit()">
  ${[...dates].map(([day, label]) => `<option value="${day}"${date === day ? " selected" : ""}>${label}</option>`).join("")}</select>
  <label for="zone">Time zone</label><select name="zone" id="zone" onchange="this.form.submit()">
  ${zones.map((item) => `<option${zone === item ? " selected" : ""}>${item}</option>`).join("")}</select><noscript><button>Apply</button></noscript></form>
  <ul>${rows}</ul>
  <p class="result ${present ? "present" : "missing"}"><span aria-hidden="true">${present ? "✓" : "!"}</span>${present ? "Closeout handoff is on the schedule" : "Closeout handoff is missing"}</p></div>
  </main></body></html>`;
}

export const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const zone = zones.includes(url.searchParams.get("zone")) ? url.searchParams.get("zone") : repro.zone;
  const date = dates.has(url.searchParams.get("date")) ? url.searchParams.get("date") : repro.date;
  if (url.pathname === "/health") {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    return res.end(JSON.stringify({ ok: true, id: repro.id, variant, present: reportOutcome(repro, variant).present }));
  }
  if (url.pathname === "/preview.css") {
    res.writeHead(200, { "content-type": "text/css" });
    return res.end(stylesheet);
  }
  if (url.pathname !== "/") {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  res.end(renderPreview(repro, variant, zone, date));
});

server.listen(port, "0.0.0.0");
