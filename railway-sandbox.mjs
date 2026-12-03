import { Sandbox } from "railway";

export const checkpointName = "daybook-repro-v1";
export const previewPort = 3000;
export const startCommand = "nohup node /app/daybook/preview.mjs </dev/null >/tmp/daybook-preview.log 2>&1 &";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function matches(url, variant) {
  try {
    const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2400) });
    const state = response.ok && await response.json();
    return state?.variant === variant && state.present === (variant === "fix");
  } catch {
    return false;
  }
}

export async function waitForPreview(id, variant, readDomain) {
  for (let attempt = 0; attempt < 26; attempt++) {
    const domain = await readDomain();
    if (domain) {
      const url = `https://${domain}`;
      if (await matches(url, variant)) return { id, url };
    }
    await sleep(600);
  }
  throw new Error("Daybook's HTTPS route did not pass its health check");
}

export async function openPreview(variant, previous) {
  if (previous && await matches(previous.url, variant)) {
    const running = await Sandbox.connect(previous.id).catch(() => null);
    if (running?.status === "RUNNING") {
      const alive = await running.heartbeat().catch(() => null);
      if (alive?.status === "RUNNING") return previous;
    }
  }
  const sandbox = await Sandbox.create(checkpointName, {
    env: { VARIANT: variant, PORT: String(previewPort) },
    idleTimeoutMinutes: Number(process.env.REPRO_IDLE_MINUTES ?? 5),
    networkIsolation: "PRIVATE",
    domains: [{ port: previewPort }],
  });

  try {
    const started = await sandbox.exec(startCommand, { timeoutSec: 12 });
    if (started.exitCode !== 0) throw new Error("Daybook did not start");
    return await waitForPreview(sandbox.id, variant, async () => {
      await sandbox.refresh();
      return sandbox.domains.find(({ port }) => port === previewPort)?.domain;
    });
  } catch (error) {
    await sandbox.destroy().catch((cleanupError) => console.error(cleanupError.message));
    throw error;
  }
}
