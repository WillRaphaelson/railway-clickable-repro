import { readFile } from "node:fs/promises";
import { railway, waitForRunning } from "./railway-cli.mjs";
import { checkpointName } from "./railway-sandbox.mjs";

const files = ["schedule.mjs", "preview.mjs", "preview.css", "repro.json"];
const setup = ["mkdir -p /app/daybook"];
for (const name of files) {
  const bytes = await readFile(new URL(`./fixture/${name}`, import.meta.url));
  setup.push(`printf %s '${bytes.toString("base64")}' | base64 --decode > /app/daybook/${name}`);
}
setup.push("node --check /app/daybook/preview.mjs", "node --check /app/daybook/schedule.mjs");

const sandbox = JSON.parse(await railway("create", "--idle-timeout-minutes", "5", "--json"));
try {
  await waitForRunning(sandbox.id);
  await railway("exec", "--id", sandbox.id, "--timeout", "20", "--", setup.join(" && "));
  const info = await railway("checkpoint", "create", checkpointName, "--id", sandbox.id, "--json");
  process.stdout.write(info);
} finally {
  await railway("destroy", sandbox.id);
}
