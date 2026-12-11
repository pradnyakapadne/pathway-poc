import assert from "node:assert/strict";
import { test } from "node:test";
import { cumulativeWindows } from "../src/timeline.js";

test("five-second buckets assign boundary touches once and preserve the short final interval", () => {
  const event = (timeSeconds, foot) => ({ timeSeconds, type: "touch", foot });
  const windows = cumulativeWindows({
    durationSeconds: 12, eventCoverage: "complete",
    events: [event(0, "left"), event(4.15, "right"), event(4.85, "left"),
      event(5, "unknown"), event(11.99, "right"), event(12, "left")],
    observations: [{ timeSeconds: 6, visibility: "occluded", phase: "turn" }]
  });
  assert.deepEqual(windows.map(({ start, end, covered }) => [start, end, covered]),
    [[0, 5, true], [5, 10, false], [10, 12, true]]);
  assert.deepEqual(windows.map(({ counts }) => counts.total), [3, 1, 1]);
  assert.deepEqual(windows.at(-1).cumulative, { total: 5, left: 2, right: 2, unknown: 1 });
  assert.equal(windows[1].observations[0].phase, "turn");
});

test("known zero and missing event coverage remain distinct", () => {
  const base = { durationSeconds: 6, events: [], observations: [] };
  assert.deepEqual(cumulativeWindows({ ...base, eventCoverage: "unknown" }), []);
  assert.ok(cumulativeWindows({ ...base, eventCoverage: "partial" }).every((window) => !window.covered));
  assert.ok(cumulativeWindows({ ...base, eventCoverage: "complete" }).every(
    (window) => window.covered && window.counts.total === 0
  ));
});
