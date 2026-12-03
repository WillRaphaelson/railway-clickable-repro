const [supplied, warm] = process.argv.slice(2);
if (!supplied) {
  console.error("Usage: node report.mjs https://your-repro-service.example [--warm]");
  process.exit(1);
}
const url = new URL("/repro/checkout-repeated-hour", supplied);

if (warm === "--warm") {
  const key = process.env.REPRO_LAUNCH_KEY;
  if (!key) throw new Error("A REPRO_LAUNCH_KEY is required to prewarm the previews.");
  const response = await fetch(new URL("/api/previews", url), {
    method: "POST",
    headers: { "x-repro-key": key },
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok) throw new Error(`Preview startup returned HTTP ${response.status}.`);
  const preview = await response.json();
  if (!preview.bug?.url || !preview.fix?.url) throw new Error("Expected two preview URLs.");
}

console.log(`Lane 06 is still awaiting payment after the processor captures $42.86 during the Chicago clock change.

[Open the repro and compare the fix](${url})

Open the repro and choose Replay both checkouts.

Expected: The register marks the same basket paid.
Observed: The affected register discards the capture as older than the authorization.`);
