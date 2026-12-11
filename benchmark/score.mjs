import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const mean = (values) => values.length
  ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const ratio = (value, total) => total > 0 ? value / total : null;
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

export function matchContacts(reference, predicted, tolerance) {
  const truth = [...reference].sort((a, b) => a.timeSeconds - b.timeSeconds);
  const guesses = [...predicted].sort((a, b) => a.timeSeconds - b.timeSeconds);
  const width = guesses.length + 1;
  // Each cell retains the most matches and then the smallest combined time error.
  const size = (truth.length + 1) * width;
  const count = new Uint32Array(size);
  const cost = new Float64Array(size);
  const choice = new Uint8Array(size);
  const better = (matches, error, cell) => matches > count[cell] ||
    (matches === count[cell] && error < cost[cell]);

  for (let i = 1; i <= truth.length; i++) {
    for (let j = 1; j <= guesses.length; j++) {
      const cell = i * width + j;
      const above = cell - width;
      const left = cell - 1;
      const diagonal = above - 1;
      count[cell] = count[above];
      cost[cell] = cost[above];
      choice[cell] = 1;
      if (better(count[left], cost[left], cell)) {
        count[cell] = count[left];
        cost[cell] = cost[left];
        choice[cell] = 2;
      }
      const error = Math.abs(truth[i - 1].timeSeconds - guesses[j - 1].timeSeconds);
      if (error <= tolerance && better(count[diagonal] + 1, cost[diagonal] + error, cell)) {
        count[cell] = count[diagonal] + 1;
        cost[cell] = cost[diagonal] + error;
        choice[cell] = 3;
      }
    }
  }

  const matches = [];
  for (let i = truth.length, j = guesses.length; i && j;) {
    const decision = choice[i * width + j];
    if (decision === 3) {
      matches.push({
        reference: truth[i - 1], prediction: guesses[j - 1],
        error: Math.abs(truth[i - 1].timeSeconds - guesses[j - 1].timeSeconds)
      });
      i--;
      j--;
    } else if (decision === 1) i--;
    else j--;
  }
  return matches.reverse();
}

export function scoreBenchmark(clips, runs, tolerance = 0.5) {
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error("Timing tolerance must be nonnegative.");
  const byId = new Map(runs.map((run) => [run.clipId, run]));
  if (byId.size !== runs.length) throw new Error("Provide one result per clip and variant.");
  if (new Set(clips.map(({ id }) => id)).size !== clips.length) throw new Error("Clip IDs must be unique.");
  const groups = new Map();
  const rows = [];
  for (const clip of clips) {
    if (!clip.id || !clip.metric) throw new Error("Each clip needs an ID and a metric group.");
    const counts = clip.reference?.counts || {};
    const reference = clip.reference?.events;
    const run = byId.get(clip.id);
    const analysis = run?.analysis;
    const errors = {};
    const group = groups.get(clip.metric) ?? {
      clips: 0, available: 0, signed: { total: [], left: [], right: [] },
      timeErrors: [], tp: 0, fp: 0, fn: 0, exhaustiveClips: 0,
      footCorrect: 0, footLabeled: 0, footPredicted: 0
    };
    groups.set(clip.metric, group);
    group.clips++;
    if (analysis) group.available++;

    for (const key of ["total", "left", "right"]) {
      if (isCount(counts[key]) && isCount(analysis?.[key])) {
        errors[key] = analysis[key] - counts[key];
        group.signed[key].push(errors[key]);
      }
    }

    let timing = null;
    if (Array.isArray(reference) && analysis) {
      const predicted = (analysis.events || []).filter((event) =>
        event.type === "touch" && Number.isFinite(event.timeSeconds));
      if (reference.some((event) => !Number.isFinite(event.timeSeconds) || event.timeSeconds < 0)) {
        throw new Error(`Invalid reference timestamp for ${clip.id}.`);
      }
      const matches = matchContacts(reference, predicted, tolerance);
      timing = {
        matched: matches.length, references: reference.length,
        meanAbsoluteTimeErrorSeconds: mean(matches.map(({ error }) => error))
      };
      group.timeErrors.push(...matches.map(({ error }) => error));
      if (clip.reference.exhaustiveEvents) {
        group.exhaustiveClips++;
        group.tp += matches.length;
        group.fp += predicted.length - matches.length;
        group.fn += reference.length - matches.length;
      }
      for (const match of matches) {
        if (!["left", "right"].includes(match.reference.foot)) continue;
        group.footLabeled++;
        if (["left", "right"].includes(match.prediction.foot)) group.footPredicted++;
        if (match.reference.foot === match.prediction.foot) group.footCorrect++;
      }
    }
    rows.push({
      clipId: clip.id, metric: clip.metric, runId: run?.id ?? null,
      available: Boolean(analysis), model: run?.model ?? null, promptVersion: run?.promptVersion ?? null,
      schemaVersion: run?.schemaVersion ?? null, usage: run?.usage ?? null,
      elapsedSeconds: Number.isFinite(run?.createdAt) && Number.isFinite(run?.updatedAt)
        ? (run.updatedAt - run.createdAt) / 1000 : null,
      errors, timing
    });
  }
  return {
    timingToleranceSeconds: tolerance,
    groups: Object.fromEntries([...groups].map(([metric, group]) => [metric, {
      clips: group.clips,
      clipsWithResult: group.available,
      counts: Object.fromEntries(Object.entries(group.signed).map(([key, errors]) => [key, {
        scored: errors.length, meanSignedError: mean(errors), meanAbsoluteError: mean(errors.map(Math.abs))
      }])),
      eventPrecision: ratio(group.tp, group.tp + group.fp),
      eventRecall: ratio(group.tp, group.tp + group.fn),
      exhaustiveClips: group.exhaustiveClips,
      matchedEvents: group.timeErrors.length,
      meanAbsoluteTimeErrorSeconds: mean(group.timeErrors),
      footLabeledMatches: group.footLabeled,
      footPredictionCoverage: ratio(group.footPredicted, group.footLabeled),
      footLabelAccuracy: ratio(group.footCorrect, group.footLabeled)
    }])),
    clips: rows
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [manifest, results, tolerance] = process.argv.slice(2);
  if (!manifest || !results) {
    console.error("Usage: node benchmark/score.mjs manifest.json runs.json [timing-tolerance-seconds]");
    process.exitCode = 1;
  } else {
    const clips = JSON.parse(await readFile(manifest, "utf8")).approvedClips;
    const runs = JSON.parse(await readFile(results, "utf8"));
    console.log(JSON.stringify(scoreBenchmark(clips, runs, tolerance === undefined ? 0.5 : Number(tolerance)), null, 2));
  }
}
