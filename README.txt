Pathway MVP

Run the application

Use Node.js 24 or later for the built-in SQLite driver. Install dependencies
in the project root and in server/ if needed. Keep the configured TwelveLabs
key in server/.env. The example file documents the available settings.

  npm install
  npm --prefix server install
  npm run build
  npm --prefix server start

Open http://127.0.0.1:5000 for the production bundle, or run npm run dev
in a second terminal and use port 3000. The default Vite proxy targets
the backend on port 5000. Both analysis and playback use same-origin API
endpoints. The POC assumes a single worker and binds to localhost.

Video and run lifecycle

Choose a library video, upload a new clip, or browse ready assets from
the configured TwelveLabs account. Import brings in compatible async
results when the provider can retrieve them. Submit reuses an identical
saved or in-progress run. Run again requests fresh inference. Clearing
the view stops browser polling and leaves the provider run in history.
The browser remembers the selected run when the page is refreshed.

SQLite and upload staging default to server/data/accounts, with one
directory per configured key. Changing the key opens a separate library
and run history. Earlier databases are preserved locally. Stop the application
before backing up the data directory, or use a SQLite-aware online backup.
The configured retention periods are enforced by the worker. Imported
footage is excluded from Pathway asset deletion. Expired playback and
saved result history have separate deadlines.

Run verification

  npx playwright install chromium
  npm test

For individual suites:

  node --test tests/analysis.test.mjs tests/timeline.test.mjs tests/benchmark.test.mjs
  node --test tests/runs.test.mjs
  node --test tests/dashboard.test.mjs

The HTTP tests run on loopback and use fake providers. The dashboard test
requires Playwright and Chromium. PATHWAY_PLAYWRIGHT can point to a bundled
Playwright module and PATHWAY_BROWSER can point to an installed Chromium
executable. These tests do not use provider quota.

Benchmark

benchmark/sources.json records dataset screening and approved reference
clips. Add one run returned by the API per approved clip to a JSON array
and include the matching clipId on each result. Score each variant separately.

  node benchmark/score.mjs benchmark/sources.json runs.json 0.5

Approved clips have an id, a metric group and a reference object with counts
and/or contact events. A contact uses timeSeconds and an optional verified
foot. Set reference.exhaustiveEvents only if all contacts in the scored span
are labeled. Run reports keep count error, timing and coverage separate.
Live experiments use the existing account and require checking the applicable
Free tier allowance before submission. Stop below 50% of the total allowance.
If the provider reports that the workload allowance is exhausted, Pathway
ends the run and keeps its uploaded asset available. Verify Billing & Plans
in the workspace that issued the configured key before submitting again.
