import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { checkpointName, readPreview, previewPort, startCommand, waitForPreview } from "./railway-sandbox.mjs";

const run = promisify(execFile);

export async function railway(...args) {
  const target = [
    "--project", process.env.REPRO_PROJECT_ID,
    "--environment", process.env.REPRO_ENVIRONMENT_ID,
  ];
  if (target.some((arg) => !arg)) throw new Error("CLI mode needs project and environment IDs.");
  const separator = args.indexOf("--");
  const command = separator === -1 ? [...args, ...target] : [
    ...args.slice(0, separator), ...target, ...args.slice(separator),
  ];
  const { stdout } = await run("railway", ["sandbox", ...command], { timeout: 50000 });
  return stdout;
}

function publicRoute(sandbox) {
  return sandbox?.domains?.find(({ port }) => port === previewPort)?.domain;
}

async function getSandbox(id) {
  const result = JSON.parse(await railway("list", "--json"));
  return (Array.isArray(result) ? result : result.sandboxes).find((sandbox) => sandbox.id === id);
}

export async function waitForRunning(id) {
  const limit = Date.now() + 45000;
  while (Date.now() < limit) {
    const current = await getSandbox(id);
    if (current?.status === "RUNNING") return;
    if (current?.status === "FAILED") break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("The sandbox did not reach RUNNING");
}

export async function openPreview(variant, previous) {
  if (previous && await readPreview(previous.url, variant)) {
    const alive = await railway("exec", "--id", previous.id, "--timeout", "10", "--", "true")
      .then(() => true, () => false);
    if (alive) return previous;
  }
  const sandbox = JSON.parse(await railway(
    "create", "--checkpoint", checkpointName, "--private-network", "--domain", String(previewPort),
    "--idle-timeout-minutes", String(Number(process.env.REPRO_IDLE_MINUTES ?? 5)),
    "--variable", `VARIANT=${variant}`, "--variable", `PORT=${previewPort}`, "--json",
  ));

  try {
    await waitForRunning(sandbox.id);
    await railway("exec", "--id", sandbox.id, "--timeout", "12", "--", startCommand);
    return await waitForPreview(sandbox.id, variant, async () => publicRoute(await getSandbox(sandbox.id)));
  } catch (error) {
    await railway("destroy", sandbox.id).catch((cleanupError) => console.error(cleanupError.message));
    throw error;
  }
}
