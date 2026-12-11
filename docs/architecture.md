# Pathway architecture guide

Pathway is a local, single-worker POC. A React dashboard calls a same-origin Express API. SQLite owns the local job and library state. TwelveLabs hosts reusable video assets, runs asynchronous Pegasus 1.6 analysis, and supplies playback manifests.

## Components and boundaries

~~~mermaid
flowchart LR
    User["Coach or reviewer"] --> UI["React dashboard"]
    UI -->|"Same-origin /api"| API["Express application"]
    API -->|"Stage new uploads"| Files["Local staging"]
    API -->|"Read and enqueue"| DB[("SQLite per configured key")]
    Worker["Background worker"] -->|"Claim and persist work"| DB
    Worker -->|"Read staged files"| Files
    Worker -->|"Asset and task APIs"| TL["TwelveLabs"]
    API -->|"List assets, import results, get HLS manifest"| TL
    TL -->|"HLS stream"| UI
~~~

- **Browser.** Stores the currently selected run and the manual count for a selected video in tab session storage. It polls run status, renders normalized results, derives five-second intervals, and uses native HLS or `hls.js` for saved video playback.
- **Express.** Receives video files and prompts, validates requests, looks up reusable runs, and exposes library, run, and playback endpoints. It keeps the TwelveLabs key on the server.
- **Worker.** Advances one eligible job per tick, persists provider identifiers, validates completed output, and invokes retention. It uses a 2.5-second default tick and keeps only one tick active in the process.
- **SQLite and staging.** Each configured key maps to its own directory. SQLite holds videos, runs, and normalized results. Upload bytes are staged until the provider asset is recorded. The original browser file may still be used for immediate preview.
- **TwelveLabs.** Stores provider assets and creates async tasks. The browser requests media from the provider using the HLS manifest returned by Pathway.

For file ownership, see the [codebase guide](codebase.md). For deployment modes and directory paths, see [setup and troubleshooting](operations.md).

## Submit, process, reopen

~~~mermaid
sequenceDiagram
    participant UI as React
    participant API as Express
    participant DB as SQLite
    participant W as Worker
    participant T as TwelveLabs
    UI->>API: POST /api/runs with file or videoId and prompt
    API->>DB: Resolve video and look for saved or active run
    alt Reusable run
        API-->>UI: 200 with existing run and reused flag
    else New run
        API->>DB: Store queued run
        API-->>UI: 202 with run ID
        W->>DB: Read due run
        opt Asset ID missing
            W->>T: Upload staged file
            W->>DB: Save provider asset ID
        end
        W->>T: Read asset status and duration
        W->>T: Create task with run ID as idempotency key
        W->>DB: Save task ID
        W->>T: Poll the task
        W->>DB: Record normalized result or failure
    end
    loop Until terminal state
        UI->>API: GET /api/runs/:id
        API-->>UI: Status, video metadata, and result when available
    end
    UI->>API: GET /api/videos/:id/playback
    API-->>UI: HLS manifest URL or playback status
~~~

## What gets reused

| Layer | Key | Effect |
| --- | --- | --- |
| Video deduplication | SHA-256 of the uploaded bytes within the active library | Identical bytes reuse an active local video record and its available provider asset. Filename changes do not change the hash. |
| Request replay | Client `requestId` | Returns the earlier run for the same video and prompt if that request arrived before. A reused ID paired with another video or prompt returns a conflict. |
| Run reuse | Video ID, exact prompt, model, prompt version, and schema version | Ordinary **Submit** returns a matching saved or active run. Failed runs are excluded from this lookup. |
| Provider task creation | Pathway run ID | The worker supplies this ID as TwelveLabs' `Idempotency-Key` and as its custom task ID. |
| Fresh analysis | **Run again** or `force: true` | Creates a new run on the selected video. The already-uploaded asset remains reusable. |

Selecting an earlier **Run history** entry performs a read. An edited prompt creates a different run signature. Browser view controls such as foot filtering and chart style do not submit analysis.

## Run states and recovery

~~~mermaid
stateDiagram-v2
    [*] --> queued
    queued --> uploading: Staged video needs an asset
    queued --> processing: Asset already recorded
    uploading --> processing: Asset ID saved or recovered
    processing --> analyzing: Asset ready and task ID saved
    analyzing --> completed: Valid result saved
    queued --> failed
    uploading --> failed
    processing --> failed
    analyzing --> failed
    completed --> expired: Saved result retention elapsed
~~~

When an upload response may have been lost, the worker searches for the generated provider filename before proceeding. It saves the asset ID before removing the staged file. Once a task ID is saved, the worker resumes by polling that task. Transient provider errors use bounded backoff. An exhausted or unsupported provider plan ends the run and surfaces an error. Runs beyond the 24-hour recovery window fail when the worker next processes them.

## Data and presentation

- **Video record.** Holds the library identity, name, provider asset reference, duration, and lifecycle data.
- **Run record.** Holds the prompt, model and schema versions, status, provider task ID, results, usage, and timestamps. One video can have many runs.
- **Normalized result.** Contains whole-clip counts, touch events, observations, visibility and coverage, confidence, and warnings. A null count means the provider could not determine it. Out-of-range events are discarded and can reduce reported coverage.
- **Timeline.** The browser groups validated events in half-open, five-second intervals. A touch at 5.00 seconds counts in the interval starting at 5.00. The final interval may be shorter. Cumulative counts come from the event list. They can differ from the whole-clip estimates.

## Operational boundaries

Pathway listens on localhost by default and assumes one worker process. The POC has no application login or user roles. The SQLite namespace separates records by configured key on one machine. Access to the process and data directory controls who can read those records. Provider asset expiry and saved result expiry are independent. Keep run history in the current namespace and review the [retention defaults](operations.md#data-and-retention) before using footage in a shared environment.
