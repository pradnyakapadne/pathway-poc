# Pathway codebase guide

The frontend package lives at the project root. Express and the TwelveLabs SDK live in a separate package under `server/`. Start with `src/main.jsx` for the UI and `server/server.js` for the runtime.

## Directory map

~~~text
pathway_mvp/
├── index.html                       Vite HTML and React mount point
├── vite.config.js                   Vite server, React plugin, and API proxy
├── package.json                     Frontend and test commands
├── package-lock.json                Frontend dependency lock
├── src/
│   ├── main.jsx                     App, library, run polling, and results
│   ├── api.js                       JSON requests, errors, and polling helpers
│   ├── prompt.js                    Default editable model prompt
│   ├── CumulativeTimeline.jsx       Timeline markers, tooltips, and interval details
│   ├── timeline.js                  Interval and cumulative count calculations
│   └── styles.css                   Layout, responsive styles, charts, and timeline
├── server/
│   ├── package.json                 Backend command and dependencies
│   ├── package-lock.json            Backend dependency lock
│   ├── .env.example                 Configuration template
│   ├── server.js                    Runtime startup, listener, and shutdown
│   ├── app.js                       Express endpoints, uploads, reuse, and import
│   ├── analysis.js                  Model schema and result normalization
│   ├── provider.js                  TwelveLabs SDK adapter
│   ├── run-worker.js                Run state transitions and recovery
│   ├── run-store.js                 SQLite tables, indexes, and queries
│   ├── data-directory.js            Configured-key directory mapping
│   └── retention.js                 Expiry, cleanup, and removal retry
├── tests/                           Node regression and Playwright browser tests
├── benchmark/                       Source manifest, pilot outputs, and scoring CLI
├── reviews/                         Review reports for the implementation phases
├── docs/                            Markdown handbook and UI screenshots
└── dist/                            Generated Vite production bundle
~~~

`server/.env` contains local settings and the provider key. `server/data/` contains local runtime files by default. Neither belongs in a source review or shared artifact.

## Follow the code

### Opening a saved run

1. `App` in [main.jsx](../src/main.jsx) loads `/api/videos` and queries `/api/runs?videoId=…` when a video is selected.
2. Choosing a run calls `monitorRun`. [api.js](../src/api.js) polls the specific run and stops at a terminal state.
3. The dashboard maps the normalized result into display values. [timeline.js](../src/timeline.js) groups event timestamps into intervals. [CumulativeTimeline.jsx](../src/CumulativeTimeline.jsx) renders the markers and calls the dashboard's seek handler.
4. For a saved clip, the app obtains the HLS URL through `/api/videos/:id/playback`. The video element or `hls.js` loads the stream for playback.

### Submitting a new run

1. [app.js](../server/app.js) validates the prompt and the staged upload or video ID. Within a SQLite transaction, it handles request replay, media reuse, and the run lookup before enqueueing.
2. [run-worker.js](../server/run-worker.js) reads eligible work through [run-store.js](../server/run-store.js), calls [provider.js](../server/provider.js), and records transitions.
3. [analysis.js](../server/analysis.js) parses and normalizes the provider response. The worker stores normalized output and provider usage for completed runs.

## Where to make common changes

| Change | Start here | Verify with |
| --- | --- | --- |
| Change the default instructions sent to the model | `src/prompt.js` and `server/analysis.js` for the prompt version | Analysis tests and a controlled benchmark |
| Add or change a result field | `server/analysis.js`, then the consumer in `src/main.jsx` | Analysis, API integration, and browser tests |
| Change the timeline markers or tooltips | `src/CumulativeTimeline.jsx` and `src/styles.css` | Dashboard browser test |
| Change interval boundary or count logic | `src/timeline.js` | Timeline tests, including exact boundaries and partial intervals |
| Modify upload, import, or reuse behavior | `server/app.js` and `server/run-store.js` | Run integration tests with mocked provider responses |
| Change retry or provider behavior | `server/run-worker.js` and `server/provider.js` | Worker and SDK request tests |
| Change data locations or retention | `server/data-directory.js`, `server/retention.js`, and startup configuration | Directory and lifecycle tests |
| Add a scoring metric | `benchmark/score.mjs` | Benchmark tests with controlled reference cases |

Update `PROMPT_VERSION` or `SCHEMA_VERSION` when an incompatible prompt or output change should bypass earlier cached runs. Verify that saved history remains readable after a schema change. The reuse signature includes these constants and the exact prompt text.

## Development loop

Start the API and Vite from separate terminals using [local setup](operations.md#first-time-setup). Run `npm test` before delivery. After frontend edits, `npm run build` regenerates `dist/` for Express. See [validation](validation.md#run-the-regression-suite) for the matching test commands and fake-provider coverage.
