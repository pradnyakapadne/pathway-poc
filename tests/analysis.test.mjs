import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeAnalysis } from "../server/analysis.js";

const base = {
  total_touches: 3, left_foot_touches: 1, right_foot_touches: 1,
  confidence: 0, event_coverage: "complete"
};
const contact = (time_seconds, foot) => ({ time_seconds, type: "touch", foot });

test("invalid JSON, missing counts, booleans and fractional counts are rejected", () => {
  for (const value of ["bad JSON", {}, { ...base, total_touches: true }, { ...base, right_foot_touches: 1.5 }]) {
    assert.throws(() => normalizeAnalysis(value, 5));
  }
});

test("unknown counts, valid zero counts and zero confidence stay distinct", () => {
  const unknown = normalizeAnalysis({
    total_touches: null, left_foot_touches: null, right_foot_touches: null,
    confidence: 0
  }, 5);
  assert.equal(unknown.total, null);
  assert.equal(unknown.confidence, 0);
  assert.ok(unknown.warnings.some((warning) => warning.includes("could not determine")));
  const zero = normalizeAnalysis({ total_touches: 0, left_foot_touches: 0,
    right_foot_touches: 0, events: [], event_coverage: "complete" }, 5);
  assert.equal(zero.total, 0);
  assert.equal(zero.eventCoverage, "complete");
  assert.deepEqual(zero.warnings, []);
});

test("normalization retains distinct subsecond contacts and marks invalid times partial", () => {
  const normalized = normalizeAnalysis(JSON.stringify({
    ...base, events: [contact(0.65, "right"), contact(0.15, "left"), contact(5, "unknown")]
  }), 5);
  assert.deepEqual(normalized.events.map((event) => event.timeSeconds), [0.15, 0.65]);
  assert.equal(normalized.eventCoverage, "partial");
  assert.ok(normalized.warnings.some((warning) => warning.includes("outside")));
});

test("inconsistent counts and incomplete coverage are visible", () => {
  const result = normalizeAnalysis({ ...base, total_touches: 1, events: [] }, 5);
  assert.equal(result.eventCoverage, "partial");
  assert.equal(result.warnings.length, 2);
  const unknownDuration = normalizeAnalysis({ ...base, events: [contact(0.1, "left")] });
  assert.equal(unknownDuration.eventCoverage, "unknown");
  assert.equal(unknownDuration.events.length, 0);
});
