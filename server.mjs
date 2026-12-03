import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { readPreview } from "./railway-sandbox.mjs";

const mode = process.env.REPRO_MODE ?? "local";
const key = process.env.REPRO_LAUNCH_KEY ?? "";
const port = Number(process.env.PORT ?? 8080);

const publicFiles = new Map([
  ["/style.css", ["style.css", "text/css"]],
  ["/app.js", ["app.js", "text/javascript"]],
]);
const route = "/repro/checkout-repeated-hour";
const html = readFileSync(new URL("./public/index.html", import.meta.url), "utf8")
  .replace('data-gated="false"', `data-gated="${mode !== "local"}"`);
const cached = new Map();
const pending = new Map();

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store" });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
}

function authorized(provided = "") {
  const expected = Buffer.from(key);
  const actual = Buffer.from(provided);
  return expected.length > 0 && expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function ensure(variant) {
  let opening = pending.get(variant);
  if (!opening) {
    opening = (async () => {
      const { openPreview } = await import(mode === "cli" ? "./railway-cli.mjs" : "./railway-sandbox.mjs");
      const result = await openPreview(variant, cached.get(variant));
      cached.set(variant, result);
      return result;
    })().finally(() => pending.delete(variant));
    pending.set(variant, opening);
  }
  return opening;
}

async function localPreview(url, variant) {
  const state = await readPreview(url, variant);
  if (!state) throw new Error(`Start the ${variant} checkout preview on ${url}`);
  return { url, steps: state.steps, fingerprint: state.fingerprint };
}

const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (req.method === "GET" && (path === "/" || path === "/repro/missing-evening-handoff")) {
    res.writeHead(302, { location: route });
    return res.end();
  }
  if (req.method === "GET" && path === route) return send(res, 200, html, "text/html");
  if (req.method === "GET" && path === "/health") return send(res, 200, { ok: true });
  const asset = req.method === "GET" && publicFiles.get(path);
  if (asset) return send(res, 200, readFileSync(new URL(`./public/${asset[0]}`, import.meta.url)), asset[1]);
  if (req.method !== "POST" || path !== "/api/previews") return send(res, 404, { error: "Unknown page" });

  try {
    if (mode !== "local") {
      if (!key) return send(res, 503, { error: "The preview runner needs a launch key." });
      if (!authorized(req.headers["x-repro-key"])) return send(res, 401, { error: "Enter the preview access key." });
      if (mode !== "cli" && !process.env.RAILWAY_TOKEN) return send(res, 503, { error: "The preview runner needs a Railway project token." });
    }
    const [bug, fix] = await Promise.all(mode === "local" ? [
      localPreview("http://localhost:3001", "bug"), localPreview("http://localhost:3002", "fix"),
    ] : [ensure("bug"), ensure("fix")]);
    if (bug.fingerprint !== fix.fingerprint || bug.steps !== fix.steps) {
      throw new Error("The two previews are using different replay inputs");
    }
    return send(res, 200, { bug, fix });
  } catch (error) {
    console.error(error.message);
    return send(res, 503, { error: "The preview could not start. Try opening it again." });
  }
});

server.listen(port, "0.0.0.0");
