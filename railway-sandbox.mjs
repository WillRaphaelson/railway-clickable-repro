import { Sandbox } from "railway";

export const checkpointName = "night-market-checkout-v1";
export const previewPort = 3000;
export const fixtureRoot = "/app/night-market";
export const fixtureFiles = ["replay.mjs", "save-replay.mjs", "preview.mjs", "preview.css", "repro.json"];
export const startCommand = `nohup node ${fixtureRoot}/preview.mjs </dev/null >/tmp/night-market-preview.log 2>&1 &`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function readPreview(url, variant) {
  try {
    const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2400) });
    const state = response.ok && await response.json();
    if (state?.id === "checkout-repeated-hour" && state.variant === variant
        && state.paid === (variant === "fix") && state.capture === 4286) return state;
  } catch {
    // A cold or expired public route can fail before returning a response.
  }
  return null;
}

export async function waitForPreview(id, variant, readDomain) {
  for (let attempt = 0; attempt < 26; attempt++) {
    const domain = await readDomain();
    if (domain) {
      const url = `https://${domain}`;
      const state = await readPreview(url, variant);
      if (state) return { id, url, steps: state.steps, fingerprint: state.fingerprint };
    }
    await sleep(600);
  }
  throw new Error("The checkout preview did not pass its health check");
}

export async function openPreview(variant, previous) {
  if (previous && await readPreview(previous.url, variant)) {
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
    if (started.exitCode !== 0) throw new Error("Checkout server did not start");
    return await waitForPreview(sandbox.id, variant, async () => {
      await sandbox.refresh();
      return sandbox.domains.find(({ port }) => port === previewPort)?.domain;
    });
  } catch (error) {
    await sandbox.destroy().catch((cleanupError) => console.error(cleanupError.message));
    throw error;
  }
}
