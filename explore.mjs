import { readFileSync } from "node:fs";
import { explore } from "./fixture/explore.mjs";

const repro = JSON.parse(readFileSync(new URL("./fixture/repro.json", import.meta.url)));
const result = explore(repro);
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(result, null, 2));
} else {
  const red = result.cases.filter(({ affected }) => affected.captured > 0 && !affected.registerPaid);
  const signatures = Object.fromEntries(result.axes.map(({ key }) => [key, [...new Set(red.map(({ state }) => state[key]))]]));
  console.log(JSON.stringify({ ...result.summary, choicesInFailingBranches: signatures }, null, 2));
}
