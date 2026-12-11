import assert from "node:assert/strict";
import { test } from "node:test";
import { matchContacts, scoreBenchmark } from "../benchmark/score.mjs";

const touch = (timeSeconds, foot) => ({ timeSeconds, foot, type: "touch" });

test("event matching keeps one-to-one matches and maximizes hits before minimizing time errors", () => {
  const reference = [touch(0.4, "left"), touch(0.8, "right")];
  const predicted = [touch(0.1, "left"), touch(0.5, "right")];
  assert.equal(matchContacts(reference, predicted, 0.31).length, 2);
  assert.equal(matchContacts(reference, [touch(0.42, "left"), touch(0.51, "left")], 0.2)[0].prediction.timeSeconds, 0.42);
});

test("score keeps separate groups, reports zero-count misses and gates exhaustive metrics", () => {
  const clips = [
    { id: "a", metric: "juggling", reference: { counts: { total: 0 } } },
    { id: "b", metric: "isolated kick", reference: { events: [touch(1, "left")] } },
    { id: "c", metric: "complete events", reference: { events: [touch(1, "right")], exhaustiveEvents: true } },
    { id: "d", metric: "juggling", reference: { counts: { total: 8 } } }
  ];
  const runs = [
    { clipId: "a", analysis: { total: 2 } },
    { clipId: "b", analysis: { events: [touch(1.1, "unknown")] } },
    { clipId: "c", analysis: { events: [touch(1, "right"), touch(5, "right")] } }
  ];
  const result = scoreBenchmark(clips, runs);
  assert.deepEqual(result.groups.juggling.counts.total, { scored: 1, meanSignedError: 2, meanAbsoluteError: 2 });
  assert.equal(result.groups.juggling.clipsWithResult, 1);
  assert.equal(result.groups["isolated kick"].eventPrecision, null);
  assert.equal(result.groups["isolated kick"].footPredictionCoverage, 0);
  assert.equal(result.groups["complete events"].eventPrecision, 0.5);
  assert.equal(result.groups["complete events"].eventRecall, 1);
  assert.equal(result.groups["complete events"].footLabelAccuracy, 1);
});
