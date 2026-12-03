# Clickable Bug Reports

A small repro for a Daybook scheduling bug. Open Thursday January 15 in Los Angeles and the affected build hides the 4:30 p.m. closeout handoff. The patched build uses the selected time zone to decide which day the event belongs to. Switch the affected build to Friday in UTC to see the original row.

## Run it locally

You need Node.js 22.13 or later. Install dependencies and run the four regression checks.

```sh
npm ci
npm test
```

In three terminals, run these commands from the repository root.

```sh
PORT=3001 VARIANT=bug node fixture/preview.mjs
PORT=3002 VARIANT=fix node fixture/preview.mjs
npm start
```

Open [the local repro](http://localhost:8080/repro/missing-evening-handoff) and choose Open repro.

## Run it with Railway sandboxes

Use an isolated Railway project for the demo. A preview joins that project's private network to publish its public HTTPS route. The fixture uses only synthetic data and does not need production services or credentials.

1. Create an environment-scoped Railway project token. Set `RAILWAY_TOKEN` in the environment where you run `npm run checkpoints`. That command uploads the local fixture, captures its named disk checkpoint, then tears down the base sandbox.
2. Start the launcher with `REPRO_MODE=railway`, the same environment's `RAILWAY_TOKEN`, and a `REPRO_LAUNCH_KEY` of your choosing. Run it locally or deploy it as a Railway service. The launch key is for the launcher. The sandbox web pages use synthetic data on public routes.
3. Open `/repro/missing-evening-handoff`, enter the launch key, and choose Open repro. You can generate a body for a pull request with `npm run report -- https://your-launcher.example`.
4. To exercise recovery immediately, destroy both test previews from the sandbox dashboard, then choose Reopen repro from the same page. The launcher restores fresh sandboxes, restarts Daybook, and waits for both health checks before exposing the previews.

The launcher can also use an authenticated local Railway CLI. Set `REPRO_PROJECT_ID` and `REPRO_ENVIRONMENT_ID` for the demo, then run `npm run checkpoints:cli`. Start the launcher with the same IDs, `REPRO_MODE=cli`, and `REPRO_LAUNCH_KEY`. This is the setup used for the local launcher in the live browser test.

After verification, destroy running test sandboxes and stop the launcher. The saved checkpoint can still be used for another run. Use a trusted repository and a verified, synthetic fixture before sharing a public preview.

- [Public sandbox domains](https://docs.railway.com/sandboxes#public-domains)
- [Railway sandbox checkpoints](https://docs.railway.com/sandboxes#checkpoints)
- [Railway project tokens](https://docs.railway.com/integrations/api#project-token)

## Share the repro in a pull request

Set the repository Actions variable `REPRO_LAUNCHER` to the hosted launcher's origin and the Actions secret `REPRO_LAUNCH_KEY` to its launch key. Run **Share Daybook repro** against a PR in the demo repository. It waits for both previews, then posts the permanent report URL. This sample runs on demand for a known fixture. In a repo with multiple reports, store the fixture and revisions for each report and generate the URL from that case ID.
