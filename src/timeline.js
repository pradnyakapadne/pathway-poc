const zero = () => ({ total: 0, left: 0, right: 0, unknown: 0 });

export function cumulativeWindows(analysis, size = 5) {
  const { durationSeconds: duration, events, observations, eventCoverage } = analysis;
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(size) || size <= 0) return [];
  if (!events.length && !observations.length && eventCoverage === "unknown") return [];
  const windows = Array.from({ length: Math.ceil(duration / size) }, (_value, index) => ({
    start: index * size,
    end: Math.min((index + 1) * size, duration),
    counts: zero(),
    events: [],
    observations: [],
    covered: eventCoverage === "complete"
  }));

  for (const event of events) {
    if (!Number.isFinite(event.timeSeconds) || event.timeSeconds < 0 || event.timeSeconds >= duration) continue;
    const window = windows[Math.floor(event.timeSeconds / size)];
    const foot = event.foot === "left" || event.foot === "right" ? event.foot : "unknown";
    window.counts[foot]++;
    window.counts.total++;
    window.events.push(event);
  }
  for (const observation of observations) {
    if (!Number.isFinite(observation.timeSeconds) || observation.timeSeconds < 0 ||
      observation.timeSeconds >= duration) continue;
    const window = windows[Math.floor(observation.timeSeconds / size)];
    window.observations.push(observation);
    if (observation.visibility !== "clear") window.covered = false;
  }

  const cumulative = zero();
  for (const window of windows) {
    for (const key of Object.keys(cumulative)) cumulative[key] += window.counts[key];
    window.cumulative = { ...cumulative };
  }
  return windows;
}
