import { readFile } from "node:fs/promises";
import { Sandbox } from "railway";
import { checkpointName, fixtureFiles, fixtureRoot } from "./railway-sandbox.mjs";

const sandbox = await Sandbox.create();
try {
  for (const path of fixtureFiles) {
    const contents = await readFile(new URL(`./fixture/${path}`, import.meta.url));
    await sandbox.files.write(`${fixtureRoot}/${path}`, contents);
  }

  const checked = await sandbox.exec(`node --check ${fixtureRoot}/preview.mjs && node ${fixtureRoot}/save-replay.mjs`);
  if (checked.exitCode !== 0) throw new Error(checked.stderr);
  process.stdout.write(checked.stdout);

  const checkpoint = await sandbox.checkpoint(checkpointName);
  console.log(JSON.stringify({ sandbox: sandbox.id, checkpoint }));
} finally {
  await sandbox.destroy();
}
