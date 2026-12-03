import { readFile, writeFile } from "node:fs/promises";
import { buildEvents, traceFor } from "./replay.mjs";

const repro = JSON.parse(await readFile(new URL("./repro.json", import.meta.url)));
const events = buildEvents(repro);
const file = new URL("./events.json", import.meta.url);
await writeFile(file, JSON.stringify(events));
console.log(JSON.stringify(traceFor(repro, events)));
