# Pathway glossary

| Term | Meaning in Pathway |
| --- | --- |
| **Asset** | A video stored in TwelveLabs. An asset can be reused for multiple analyses. |
| **Asynchronous task** | A TwelveLabs inference job whose state is checked after creation. Pathway saves the task ID for later polling. |
| **Cache hit** | A submission that returned an existing active or completed run. |
| **Clip** | The video selected for analysis or review. |
| **Complete coverage reported** | The model reported complete event coverage for the relevant output and Pathway kept that status after validation. This is a provider claim for review. |
| **Confidence** | The model's own estimate of certainty, shown as a percentage when present. It is distinct from measured count agreement. |
| **Count agreement** | In the dashboard, 100% minus the relative difference between the model and a nonzero manual count, clamped to zero. |
| **Cumulative** | The sum of reported contacts through the end of an interval. |
| **Event** | A reported contact with a timestamp in seconds relative to the beginning of the clip. |
| **Event coverage** | The reported completeness of the timed event list. With partial coverage, interval values include only reported contacts. |
| **Foot filter** | Display control for both feet, left only, or right only. |
| **Foot side uncertain** | The model reported a touch but could not reliably identify the foot. In the UI that contact contributes to Total and is excluded from left and right counts. |
| **Ground truth** | Reference labels used for evaluation. The pilot uses exploratory video-frame observations and records the method and scope. |
| **HLS manifest** | A playlist URL used to stream saved video from the provider. |
| **Idempotency** | Returning or recovering the same operation when it is retried with the same identity. Pathway uses client request IDs and provider task idempotency keys at different stages. |
| **In interval** | The reported count within the selected timeline window only. |
| **Inference** | A model run on a video and prompt that may use provider allowance. |
| **Local video ID** | The identifier assigned by Pathway to an entry in the video library. It is separate from the provider asset ID. |
| **Manual count** | A count entered by the person reviewing a video. Pathway stores it in the current browser tab session for that video. |
| **Observation** | Timestamped model metadata about phase, visibility, or another detail. It does not add to the touch count. |
| **Pegasus 1.6** | The TwelveLabs model Pathway currently selects for new analyses. |
| **Prompt** | The instruction sent to the model. Exact text is part of the run reuse signature. |
| **Retention** | The age-based policy for abandoned upload files, Pathway-owned footage, and completed results. |
| **Run** | A Pathway record for a specific analysis of a video. It holds the prompt, settings, progress, and eventual result or error. |
| **Run history** | Saved analyses listed for a selected video. |
| **Schema version** | The version of the result contract used to normalize output and look up reusable runs. |
| **Touch** | A visible foot-to-ball contact by the player being assessed. Bounces and near misses are outside the default counting instructions. |
| **Touch frequency** | Estimated contacts per unit of video time. |
| **Workload allowance** | Provider account capacity available for operations such as analysis. See the current workspace's **Billing & Plans** for its usage. |

For controls, return to the [UI guide](user-guide.md). For lifecycle states and reuse rules, see [architecture](architecture.md).
