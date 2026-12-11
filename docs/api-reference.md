# Pathway local API reference

The browser uses same-origin `/api` routes. For scripts on the same machine, the default base is `http://127.0.0.1:5000`. Vite on `http://localhost:3000` proxies the same routes. Requests to Pathway use the local instance. The server adds the provider credentials when it calls TwelveLabs.

## Operations

| Method and path | Purpose | Main response |
| --- | --- | --- |
| `GET /api/health` | Check process startup | Status and a boolean showing whether a key is configured |
| `GET /api/videos` | List local videos for the current configured key | Array of video records |
| `GET /api/runs` | List local run history | Array of run records |
| `GET /api/runs?videoId=<id>` | List runs for one video | Array of run records, newest first |
| `GET /api/runs/:id` | Read one saved run or poll a run in progress | Run response, or `404` if absent |
| `POST /api/runs` | Submit a file or analyze a library video | `202` for a queued run or `200` for a reused run |
| `GET /api/videos/:id/playback` | Look up playback for a saved video | `{url,status}`, or `410` if the video has expired or is unavailable at the provider |
| `GET /api/provider/videos?page=1` | Browse ready videos in the configured provider account | `{videos,hasMore}` |
| `POST /api/videos/import` | Import a ready provider video and compatible prior async results | `{video,importedRuns,skippedRuns,importWarning?}` |

The health flag checks configuration presence. Use a library or provider read to verify the part of the workflow you are troubleshooting.

## Submit or reuse a run

Use multipart form data for a local file. Use JSON for a saved `videoId`. If a file is present, Pathway uses its bytes to identify the video. The upload cap is 200 MB.

| Field | Meaning |
| --- | --- |
| `video` | Multipart file with a video MIME type |
| `videoId` | Pathway library ID when reusing a saved video |
| `prompt` | Nonblank text, up to 20,000 characters |
| `force` | Optional. Use `true` for a fresh analysis. The string `"true"` is accepted for multipart submissions. |
| `requestId` | Optional unique ID from the client, 16 to 64 characters. Use letters, digits, underscores, or hyphens. Reuse it to retry the same submission. |

Read-only PowerShell examples. The run example selects an existing record and makes no submission.

~~~powershell
$base = 'http://127.0.0.1:5000'
Invoke-RestMethod "$base/api/health"
$library = Invoke-RestMethod "$base/api/videos"
if ($library.Count -gt 0) {
    $videoId = $library[0].id
    Invoke-RestMethod "$base/api/runs?videoId=$videoId" |
        Select-Object id, status, model
}
~~~

Illustrative JSON body for `POST /api/runs` against an existing video ID. Sending it can start inference if there is no matching saved run.

~~~json
{
  "videoId": "PATHWAY_VIDEO_ID",
  "prompt": "Count visible foot-to-ball contacts by the player in view.",
  "force": false
}
~~~

For a new file, an equivalent submission looks like this. It can upload footage and use provider allowance.

~~~powershell
curl.exe -F "video=@./drill.mp4" -F "prompt=Count visible foot-to-ball contacts." http://127.0.0.1:5000/api/runs
~~~

The API includes `reused` on the submission response. Persist the returned `id` and poll its GET endpoint. You can reopen an existing ID directly without POSTing again.

## Read the response

| Object | Fields |
| --- | --- |
| Video | `id`, `name`, `durationSeconds`, `origin`, `expired`, `reusable`, `playbackAvailable` |
| Run | `id`, `video`, `status`, `prompt`, `model`, `promptVersion`, `schemaVersion`, `createdAt`, `updatedAt`, `error`, `analysis`, `usage` |
| Analysis | `schemaVersion`, `total`, `left`, `right`, `durationSeconds`, `events`, `observations`, `eventCoverage`, `warnings`, `confidence`, `speed`, `description` |
| Touch event | `timeSeconds`, `type` (`touch`), `foot`, `note` |
| Observation | `timeSeconds`, `phase`, `visibility`, `note` |

Run timestamps are Unix milliseconds. Event and duration fields are seconds. Counts, duration, confidence, provider usage, and a run's analysis can be null when unavailable. Confidence is a model estimate on a 0–1 scale. Contact foot values are `left`, `right`, or `unknown`. The UI includes side-uncertain contacts only in the total.

Statuses `queued`, `uploading`, `processing`, and `analyzing` are active. `completed`, `failed`, and `expired` are terminal for polling. Provider playback can have its own pending state. A `playbackAvailable` video has a retained asset reference. Check the playback endpoint for a ready manifest.

## Provider browsing and import

`page` is a positive integer. Browsing returns ready assets for the configured key. Import accepts a JSON body with `assetId` and checks that the provider asset is a ready video. Asset IDs from TwelveLabs and local Pathway video IDs are separate. The import handler looks at the first page of up to 20 provider tasks and imports compatible completed results it can retrieve.

## Errors

Pathway API errors use `{"error":"…"}`. Invalid input can return `400`, a missing record `404`, a submission conflict or unavailable video `409`, expired playback `410`, oversized upload `413`, and missing provider configuration `503`. Unexpected exceptions return `500`. An asynchronously failed run can still be read with HTTP `200` and will have `status: "failed"` and an `error`. An HTML 404 on a Pathway endpoint usually means the request reached a stale or different backend. See [troubleshooting](operations.md#troubleshooting).
