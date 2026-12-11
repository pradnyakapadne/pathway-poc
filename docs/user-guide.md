# Pathway UI and usage guide

Use Pathway to review football touches in a clip, compare a model count with your own count, and reopen earlier analyses. For the fastest demonstration, open a completed run from **Video library** and **Run history**.

## Open Pathway and choose a video

Open [Pathway on port 3000](http://localhost:3000/) in development or [port 5000](http://127.0.0.1:5000/) for the production build. See [setup](operations.md#first-time-setup) if the app is not running.

![Pathway home screen with the video upload, saved video selector, and empty results panel](images/01-start.png)

The left panel contains the video, library, prompt, and submission controls. The right panel fills once a completed run is available.

| To do this | Use this control |
| --- | --- |
| Analyze a clip from your computer | **Browse files**, then choose the clip |
| Work with a clip already saved in Pathway | **Video library** |
| View past results for the selected video | **Run history** |
| Bring a ready provider video into the local library | **Browse TwelveLabs videos** |

## Upload and analyze a new clip

1. Under **Video input**, select **Browse files** and choose a video up to 200 MB. MP4, MOV, and WebM are typical choices. Local preview depends on the browser's codec support, and TwelveLabs must be able to process the file.
2. Use the video player to check that the clip shows the player and ball. For a clear review, frame the player's feet and ball together and avoid cuts across the action.
3. Review **Analysis prompt**. The default asks for visible foot-to-ball contacts, left and right classifications where clear, timestamps, and observations. If you edit it, specify which player or drill to count and keep the focus on visible contacts.
4. Leave **Resolution label** at **Original** unless you want a label for the session. It has no effect on the uploaded video, the model input, or reuse.
5. Click **Submit** once. Pathway reports queueing, upload, processing, and analysis as the run advances. A matching run may reopen immediately.

![Analysis prompt, foot filter, Submit button, and Run again button](images/04-prompt-and-submit.png)

**Foot filter** changes which foot the dashboard displays. It does not change the prompt sent to the model. While a run is being viewed, you can leave the page or refresh it. Refreshing the same tab can resume monitoring the selected run.

## Reopen, reuse, and rerun

1. Choose a video under **Video library**.
2. Open **Run history**. Entries show their time, status, model, and the beginning of the saved prompt.
3. Pick a **completed** entry. Pathway reopens the result and restores its prompt. If provider playback is available, the video appears above the library controls.

![Saved Dynamo penalty clip with a completed Pegasus 1.6 run selected in Run history](images/02-library-history.png)

| Button or choice | Effect on analysis |
| --- | --- |
| Open an entry in **Run history** | Reads the saved result. |
| **Submit** with the same video, exact prompt, and analysis versions | Reuses a matching completed or in-progress run when available. |
| **Submit** with a different prompt | Creates a new analysis for the selected video. |
| **Run again** | Creates a fresh analysis even when a matching result exists. |
| **Clear session** | Clears the current view and stops browser polling. Runs remain in history and processing continues on the backend. |

### Import from TwelveLabs

Select **Browse TwelveLabs videos**, then choose a ready clip from the **TwelveLabs videos** list. Use **Previous** and **Next** if there are multiple pages. Pathway adds the clip to the current local library and attempts to bring in compatible, retrievable completed async results. Review the import message for any skipped entries. If an imported clip has no useful saved result, you can submit an analysis explicitly.

![The TwelveLabs browse controls with a dropdown for a video to import](images/03-provider-import.png)

The list comes from the account connected with the current API key. If a clip says **Video expired**, its results may still be available in **Run history** while playback is unavailable. See [expiry and account changes](operations.md#data-and-retention).

## Read the dashboard

![Dashboard cards for total touches, left foot, right foot, movement speed, video duration, and touch frequency](images/05-performance-overview.png)

| UI metric | How to interpret it |
| --- | --- |
| **Total Ball Touches** | Whole-clip model estimate. With a foot filter selected, the primary card shows touches for that foot. |
| **Left Foot Touches** and **Right Foot Touches** | Contacts the model attributed to the player's left or right foot. A touch without a reliable side contributes to **Total**. |
| **Movement Speed** | Qualitative movement label from the model. |
| **Video Duration** | Clip playback duration when available. |
| **Touch Frequency** | Estimated touches divided by clip duration. |
| **Graph Filters** | **All graphs**, **Combined graph**, and **Separate graphs** change how chart cards are displayed. The metric checkboxes control the corresponding views. Chart cards that offer **Line** and **Bar** use the same category values in either mode. |

![Graph view dropdown and metric visibility checkboxes](images/06-graph-filters.png)

### Use the cumulative touch timeline

Use the horizontal scrollbar to move through the clip. The bottom axis shows video time, and each marker sits at its reported timestamp.

1. Read **In interval** for touches in each five-second window and **Cumulative** for the running count through its end. The unfiltered view shows **Total**, **Left foot**, and **Right foot**. **Partial coverage** means the reported events may be incomplete.
2. Hover over or keyboard-focus an interval, touch, or observation to open its tooltip. Touch tooltips show the exact time, foot label, and any model note. Observation tooltips show the reported phase, visibility, and note when available.
3. Orange marks a left-foot touch, blue marks a right-foot touch, and gray marks a touch with no foot label. Purple diamonds mark observations. Select a touch to jump to its timestamp when playback is available.

![Sample analysis showing an interval count table and color-coded touches on a scrollable video-time axis](images/07-timeline-tooltip.png)

The timeline sums reported timestamped events. The dashboard overview uses the model's whole-clip estimates. If timestamped events cover only part of the clip, the final cumulative value can differ from the overview total.

### Compare the model count with a manual count

1. Watch the clip and count each distinct visible foot-to-ball contact once. Apply the same rule you used in the prompt.
2. Find **Touch count agreement** and type a whole number in **Manually counted total touches**. Zero is supported.
3. Compare **Touch Difference**, **Error Margin**, and **Count Agreement**. For a nonzero manual count, an example of 20 manual touches and 18 reported touches gives a difference of 2, a 10% relative error, and 90% count agreement. A manual count of zero still gives an absolute difference. The percentage fields show **N/A**.

![Manual count of one compared with the reported count of one in the touch count agreement card](images/08-count-agreement.png)

The manual count is stored for the selected video in the current browser tab session. The comparison measures agreement for that clip. Review [benchmark results](validation.md) for experiments across labeled clips.

### Review coverage and notes

The **Quality & validation notes** panel includes the model's description, warnings, and confidence when supplied. A shown confidence percentage is the model's estimate. Treat unclear contacts as candidates for replay and manual review.

![Quality and validation notes showing a model confidence value and review guidance](images/09-quality-notes.png)

For help with a 404, missing video, or quota message, see [troubleshooting](operations.md#troubleshooting). Screenshots are from a saved result on Visem's [Dynamo penalty clip](https://commons.wikimedia.org/wiki/File:FC_Dynamo_Kyiv_vs_FK_Partizan_07-12-2017_(penalty_kick_for_Dynamo).webm), licensed [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
