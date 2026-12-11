# Validation and benchmark guide

The software suite checks application behavior. The live pilot measures model outputs against two frame-inspected reference clips. Keep those two kinds of evidence separate when presenting the POC.

## Run the regression suite

From the project root, install dependencies as described in [setup](operations.md#first-time-setup), then run:

~~~powershell
npx playwright install chromium
npm test
npm run build
~~~

The HTTP integration tests bind to loopback and use fake provider responses. The dashboard browser test runs Chromium. If the environment already has a compatible browser, set `PATHWAY_BROWSER` to its executable. `PATHWAY_PLAYWRIGHT` can point to an available Playwright module. The suite does not submit real inference.

| Suite | Checks |
| --- | --- |
| `tests/analysis.test.mjs` | Result validation, unknown values versus zero, and event coverage |
| `tests/api.test.mjs` | JSON errors and the diagnosis of an HTML 404 |
| `tests/benchmark.test.mjs` | Event matching and metrics with missing or incomplete reference data |
| `tests/dashboard.test.mjs` | Clip and run selection, chart state, tooltip counts, seek behavior, and saved-run reuse |
| `tests/data-directory.test.mjs` | Data separation between configured keys |
| `tests/runs.test.mjs` | HTTP lifecycle, restart recovery, deduplication, provider import, retention, and SDK request behavior |
| `tests/timeline.test.mjs` | Five-second boundaries, shortened final windows, and cumulative counting |

If you only changed the timeline, start with `node --test tests/timeline.test.mjs tests/dashboard.test.mjs`. The delivery checks are recorded in the reviews for [UI stability](../reviews/phase-1.txt), [analysis validation](../reviews/phase-2.txt), [async processing](../reviews/phase-3.txt), [reuse and retention](../reviews/phase-4.txt), [timeline](../reviews/phase-5.txt), and [live pilot](../reviews/phase-6.txt).

## What the pilot measured

The pilot used two openly licensed penalty videos from the same match. Each video had one frame-inspected reference contact from the penalty taker. Pegasus 1.6 analyzed each of the two videos with both prompts. Timing used a 0.50-second tolerance and one-to-one event matching.

| Pegasus 1.6 variant | Exact clip counts | Mean absolute count error | Contacts matched within 0.50 s | Mean absolute timing error on matches |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 2 of 2 | 0.00 touches | 2 of 2 | 0.20 s |
| Focused | 1 of 2 | 0.50 touches | 0 of 2 | Unavailable |

The baseline reported 3.50 s for both kicks, compared with references at 3.246 s and 3.646 s. The focused prompt missed the first kick and placed the second at 3.00 s, 0.646 s from its reference. The baseline remained the default. The trial does not establish left/right attribution, juggling accuracy, or continuous-drill accuracy. No coach agreement score was measured. [Source manifest](../benchmark/sources.json) · [Pilot scores](../benchmark/pilot-scores.json) · [Phase 6 review](../reviews/phase-6.txt)

## Test footage for future benchmarks

Use all videos in `D:\VirtueCloud\VirtueCloud_QA_Evidence\Pathway_POC\Video\Anotated_videos` as the footage for future Pathway testing. The penalty clips above are historical pilot evidence only.

## Score another benchmark

~~~mermaid
flowchart LR
    Clips["Approved clips"] --> Ref["Record reference counts and events"]
    Clips --> Runs["Collect one run per clip and prompt"]
    Ref --> Score["Run scoring CLI with a fixed tolerance"]
    Runs --> Score
    Score --> Summary["Report metrics with coverage"]
~~~

1. Identify footage cleared for provider processing. Record the source, license, clip ID, metric group, and the reference labels before seeing model output. Use frame-relative seconds and mark the kicking side only where the reference supports it.
2. Set `reference.exhaustiveEvents` only where the target contacts for the scored span are all labeled. An isolated event reference can support timing without supporting event precision or recall.
3. Keep one result per clip per variant. Use the matching `clipId` on each API run record. Record the exact prompt, model, and schema versions. Check current provider allowance before live work and reuse saved runs where possible.
4. Run the score command separately for each variant and report results for the same clips. Keep the tolerance fixed between variants.

Run `node benchmark/score.mjs <reference-manifest.json> <runs.json> 0.5` for each prompt variant.

The scorer reports the number of clips with a result, the number scored for each count, count error, matched-event timing error, and foot-label measures where the reference supports them. A null metric has no eligible denominator. Avoid comparing a low matched-event timing error without checking how many events matched.

| Metric | Interpretation |
| --- | --- |
| Mean absolute count error | Average absolute difference between reference and reported count |
| Mean signed error | Average model count minus reference count. Positive values indicate overcounting. |
| Event precision | Matched predicted events divided by predicted events on the applicable exhaustive references |
| Event recall | Matched reference events divided by all events on those exhaustive references |
| Mean absolute timestamp error | Average timestamp difference for matched events |
| Foot-label accuracy | Correct side divided by matched reference events with a side label |
