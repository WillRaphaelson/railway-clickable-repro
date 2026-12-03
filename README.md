# Clickable Bug Reports

Night Market Grocery is a synthetic checkout that gets wedged during the fall clock change. A cashier suspends and resumes a basket, removes an extra milk, and relinks the loyalty account. A manager approves a shelf price, and the cashier takes payment. The register authorizes at 01:59:58 CDT. Four seconds later, the payment processor captures $42.86 at 07:00:02 UTC, which the store displays as 01:00:02 CST. The affected register mistakenly treats the capture as older than the authorization.

## Run it locally

You need Node.js 22.13 or later. Install dependencies, then run the regression checks.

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

[Open the checkout repro](http://localhost:8080/repro/checkout-repeated-hour), choose **Open repro**, then select **Replay both checkouts**. Switch the affected build to an ordinary night and advance it again. Each side starts from the same deterministic 1,044-event trace. The launcher exposes the matching fingerprint and a JSON download. All shoppers, accounts, grocery transactions, and payments in the demo are fixtures.

## Search the checkout states

Run `npm run explore` to replay the 192 combinations of basket history, price approval, clock timing, rewards account, item removal, and capture retry against both builds. The summary shows which choices appeared in the 12 affected mismatches and verifies there are zero on the patched build. Run `node explore.mjs --json` for all paths and their outcomes.

## Run it with Railway sandboxes

Use a dedicated Railway project for the demo. The previews join its private network to publish their public HTTPS routes.

1. Set `RAILWAY_TOKEN` to an environment-scoped token, then run `npm run checkpoints`. It builds and saves the event trace on the checkpoint's disk and destroys the base sandbox.
2. Start the launcher with `REPRO_MODE=railway`, the same environment's `RAILWAY_TOKEN`, and a `REPRO_LAUNCH_KEY` of your choosing. Run it locally or deploy it as a Railway service. The launch key gates the launcher, and the two sandbox pages serve synthetic data on public routes.
3. Open `/repro/checkout-repeated-hour`, enter the launch key, and choose **Open repro**. Every preview replays the saved inputs in a fresh process. The controller waits for both health checks and verifies that their input digests match.
4. To verify restoration immediately, destroy both test previews from the sandbox dashboard and choose **Reopen repro**. The report stays at the same path and offers two fresh copies once ready.

The launcher can also use an authenticated local Railway CLI. Set `REPRO_PROJECT_ID` and `REPRO_ENVIRONMENT_ID`, then run `npm run checkpoints:cli`. Start the launcher with the same IDs, `REPRO_MODE=cli`, and `REPRO_LAUNCH_KEY`. This is the launcher setup used in the live browser test.

After verification, destroy active test sandboxes and stop the launcher. You can reuse the checkpoint.

- [Railway sandbox public domains](https://docs.railway.com/sandboxes#public-domains)
- [Railway sandbox checkpoints](https://docs.railway.com/sandboxes#checkpoints)
- [Railway project tokens](https://docs.railway.com/integrations/api#project-token)

## Share the repro in a pull request

Set the repository Actions variable `REPRO_LAUNCHER` to the hosted launcher's origin and the Actions secret `REPRO_LAUNCH_KEY` to its launch key. Run **Share grocery checkout repro** against a PR in the demo repository. It waits for both previews, then posts the permanent report URL. This sample workflow runs on demand for a known fixture. In a repo with more than one repro, store the fixture and revisions for each case and use its ID to generate the URL.
