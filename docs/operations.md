# Local setup and troubleshooting

Use this runbook to start Pathway, connect the intended TwelveLabs account, and diagnose local failures. The default configuration is a single backend on loopback with one worker.

## First-time setup

1. Use Node.js 24 or later. Pathway's backend uses the built-in `node:sqlite` module.
2. Install both packages from the project root.

   ~~~powershell
   npm install
   npm --prefix server install
   ~~~

3. If `server/.env` is absent, copy [server/.env.example](../server/.env.example) to `server/.env`. Set `TWELVELABS_API_KEY` in that file. Keep the existing file if it is already configured.
4. Start the app in either mode below. Confirm that the local API returns JSON.

| Mode | Commands | Open |
| --- | --- | --- |
| Edit or debug the frontend | Run `npm --prefix server start` and `npm run dev` in separate terminals | [http://localhost:3000/](http://localhost:3000/) |
| Serve a built demo | Run `npm run build`, then `npm --prefix server start` | [http://127.0.0.1:5000/](http://127.0.0.1:5000/) |

Vite strictly uses port 3000 and proxies `/api` to `127.0.0.1:5000`. Express serves `dist/` when a build is present. If you change the backend port and use Vite, update the proxy target in [vite.config.js](../vite.config.js) and restart Vite.

~~~powershell
$base = 'http://127.0.0.1:5000'
Invoke-RestMethod "$base/api/health"
Invoke-RestMethod "$base/api/videos" | Select-Object name, playbackAvailable
~~~

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `TWELVELABS_API_KEY` | Unconfigured | Selects the provider account and local data namespace |
| `PORT` | `5000` | Express HTTP port |
| `PATHWAY_HOST` | `127.0.0.1` | Express bind address |
| `PATHWAY_DATA_DIR` | `server/data` under the project | Base directory for local account databases and staging. A relative override resolves from the backend process working directory. |
| `PATHWAY_STAGING_HOURS` | `24` | Age threshold for abandoned staging files |
| `PATHWAY_FOOTAGE_DAYS` | `30` | Age threshold for inactive, Pathway-owned video assets |
| `PATHWAY_RESULTS_DAYS` | `90` | Age threshold for completed analysis results |

Restart Express after changing the key or runtime settings. Keep secrets in the server environment. The POC has no application-level login, so the loopback default suits local use.

## Data and retention

~~~text
server/data/
└── accounts/
    └── <key-derived namespace>/
        ├── pathway.sqlite       Videos, runs, results, and usage
        └── uploads/             Temporary staged video files
~~~

Changing keys selects a separate namespace. Earlier local histories remain on disk and are not merged into the new one. Use **Browse TwelveLabs videos** for ready assets available to the currently configured key.

The worker normally removes staging after recording a successful upload. The retention sweep handles abandoned files. It also expires Pathway-owned footage after the configured period based on last analysis activity or, if absent, creation time. Active runs protect their referenced videos and staging files. Imported footage is outside Pathway's provider-deletion sweep. Completed results expire separately, leaving the run record with `expired` status. A saved result can remain readable after its video stops playing.

The sweep runs in the worker, which requires the provider configuration. Closing the browser leaves the backend and worker running. Stop Express before copying its data directory for a backup, or use a SQLite-aware online backup. Include the account directory and outstanding staging files if active work must be recoverable.

## Troubleshooting

| Symptom | Check and recovery |
| --- | --- |
| **Health works, Video library returns an HTML 404** | Query `/api/videos` on ports 5000 and 3000. A working current backend returns a JSON array, possibly empty. Stop the stale Pathway backend and start `npm --prefix server start` from this project. Refresh the page after the direct response is correct. |
| **Connection refused or Vite proxy error** | Start Express first. Check that it bound to the proxy address and port. If the port is already occupied, identify the process before stopping anything. |
| **Library is empty after changing the key** | This is expected when the new key opens a fresh namespace. Check the configured account and use the provider browser to import available assets. |
| **TwelveLabs is not configured** | Check that `TWELVELABS_API_KEY` is set in `server/.env` or the process environment. Restart Express to load the change. |
| **Account allowance is exhausted** | Verify **Billing & Plans** in the TwelveLabs workspace that issued the configured key. The failed run preserves a usable uploaded asset when one was created. Once the account issue is resolved, use that asset for a new submission. |
| **A run appears stuck** | Reopen it in **Run history** and inspect `GET /api/runs/:id`. Confirm the backend worker is running. Check the returned status and error before submitting again. Restarting the current backend can resume work from persisted provider IDs. |
| **Video preview or seek is unavailable** | Check the video record and its playback endpoint. HLS can still be preparing, an imported asset can lack a manifest, or the video can have expired. Try playback again after the manifest is ready. Saved results can still be reviewed when retained. |
| **A count is blank or the timeline says partial** | Open the quality notes and replay the relevant interval. Unknown results or incomplete event coverage may explain the missing value. |
| **Browser tests cannot launch Chromium** | Run `npx playwright install chromium`. Alternatively set `PATHWAY_BROWSER` to a compatible local Chromium executable. |

For a quota or device comparison, preserve the run ID, model, prompt version, and observed error before changing settings. Provider usage in the run is separate from the Workload percentage shown in the provider dashboard.
