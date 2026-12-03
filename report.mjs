const [supplied, warm] = process.argv.slice(2);
if (!supplied) {
  console.error("Usage: node report.mjs https://your-repro-service.example [--warm]");
  process.exit(1);
}
const url = new URL("/repro/missing-evening-handoff", supplied);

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

console.log(`The 4:30 handoff disappears from Thursday's schedule in America/Los_Angeles.

[Open the repro and compare the fix](${url})

Expected: Closeout handoff is visible at 4:30 PM on Jan 15.
Observed: The affected build returns two handoffs and omits closeout.`);
