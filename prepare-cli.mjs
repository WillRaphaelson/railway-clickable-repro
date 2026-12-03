import { readFile } from "node:fs/promises";
import { railway, waitForRunning } from "./railway-cli.mjs";
import { checkpointName, fixtureFiles, fixtureRoot } from "./railway-sandbox.mjs";

const setup = [`mkdir -p ${fixtureRoot}`];
for (const name of fixtureFiles) {
  const bytes = await readFile(new URL(`./fixture/${name}`, import.meta.url));
  setup.push(`printf %s '${bytes.toString("base64")}' | base64 --decode > ${fixtureRoot}/${name}`);
}
setup.push(`node --check ${fixtureRoot}/preview.mjs`, `node ${fixtureRoot}/save-replay.mjs`);

const sandbox = JSON.parse(await railway("create", "--idle-timeout-minutes", "5", "--json"));
try {
  await waitForRunning(sandbox.id);
  const trace = await railway("exec", "--id", sandbox.id, "--timeout", "20", "--", setup.join(" && "));
  process.stdout.write(trace);
  const info = await railway("checkpoint", "create", checkpointName, "--id", sandbox.id, "--json");
  process.stdout.write(info);
} finally {
  await railway("destroy", sandbox.id);
}
