import { readFile } from "node:fs/promises";
import { Sandbox } from "railway";
import { checkpointName } from "./railway-sandbox.mjs";

const files = ["repro.json", "schedule.mjs", "preview.mjs", "preview.css"];
const sandbox = await Sandbox.create();
try {
  for (const path of files) {
    const contents = await readFile(new URL(`./fixture/${path}`, import.meta.url));
    await sandbox.files.write(`/app/daybook/${path}`, contents);
  }

  const checked = await sandbox.exec("node --check /app/daybook/preview.mjs && node --check /app/daybook/schedule.mjs");
  if (checked.exitCode !== 0) throw new Error(checked.stderr);

  const checkpoint = await sandbox.checkpoint(checkpointName);
  console.log(JSON.stringify({ sandbox: sandbox.id, checkpoint }));
} finally {
  await sandbox.destroy();
}
