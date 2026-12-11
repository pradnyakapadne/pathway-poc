export const MODEL = "pegasus1.6";
export const SCHEMA_VERSION = 1;
export const PROMPT_VERSION = 1;

const speeds = ["slow", "moderate", "fast", "uncertain"];
const feet = ["left", "right", "unknown"];
const coverage = ["complete", "partial", "unknown"];
const nullable = (schema) => ({ anyOf: [schema, { type: "null" }] });
const object = (properties) => ({ type: "object", properties, required: Object.keys(properties) });
const enumeration = (values) => ({ type: "string", enum: values });
const count = nullable({ type: "integer", minimum: 0 });

export const responseFormat = {
  type: "json_schema",
  jsonSchema: object({
    total_touches: count,
    left_foot_touches: count,
    right_foot_touches: count,
    estimated_speed: enumeration(speeds),
    drill_description: { type: "string" },
    confidence: nullable({ type: "number" }),
    event_coverage: enumeration(coverage),
    events: {
      type: "array",
      items: object({
        time_seconds: { type: "timestamp", format: "seconds" },
        type: enumeration(["touch"]),
        foot: enumeration(feet),
        note: { type: "string" }
      })
    },
    observations: {
      type: "array",
      items: object({
        time_seconds: { type: "timestamp", format: "seconds" },
        phase: { type: "string" },
        visibility: enumeration(["clear", "occluded", "unknown"]),
        note: { type: "string" }
      })
    }
  })
};

export function normalizeAnalysis(raw, duration) {
  let value;
  try {
    value = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    throw new Error("The provider returned invalid JSON.");
  }
  const keys = ["total_touches", "left_foot_touches", "right_foot_touches"];
  if (!value || Array.isArray(value) || !keys.every((key) =>
    value[key] === null || (Number.isSafeInteger(value[key]) && value[key] >= 0)
  )) {
    throw new Error("The provider must return whole, nonnegative counts or null.");
  }

  const durationSeconds = Number.isFinite(duration) && duration > 0 ? duration : null;
  const inVideo = (record) => durationSeconds !== null &&
    Number.isFinite(record?.time_seconds) && record.time_seconds >= 0 &&
    record.time_seconds < durationSeconds;
  const warnings = [];
  const sourceEvents = Array.isArray(value.events) ? value.events : [];
  const events = sourceEvents.filter((event) =>
    inVideo(event) && event.type === "touch" && feet.includes(event.foot)
  ).map(({ time_seconds, type, foot, note }) => ({
    timeSeconds: time_seconds, type, foot, note: typeof note === "string" ? note : ""
  })).sort((first, second) => first.timeSeconds - second.timeSeconds);
  const observations = (Array.isArray(value.observations) ? value.observations : [])
    .filter((observation) => inVideo(observation) &&
      ["clear", "occluded", "unknown"].includes(observation.visibility))
    .map(({ time_seconds, phase, visibility, note }) => ({
      timeSeconds: time_seconds,
      phase: typeof phase === "string" ? phase : "",
      visibility,
      note: typeof note === "string" ? note : ""
    })).sort((first, second) => first.timeSeconds - second.timeSeconds);
  let eventCoverage = coverage.includes(value.event_coverage) && Array.isArray(value.events)
    ? value.event_coverage : "unknown";
  if (durationSeconds === null) {
    warnings.push("Video duration could not be verified. Event times are unavailable.");
    eventCoverage = "unknown";
  } else if (events.length !== sourceEvents.length) {
    warnings.push("Some events had invalid fields or timestamps outside the video.");
    eventCoverage = "partial";
  }
  const [total, left, right] = keys.map((key) => value[key]);
  if (total !== null && left !== null && right !== null && left + right > total) {
    warnings.push("Left and right counts exceed the reported total.");
  }
  if (eventCoverage === "complete" && total !== null && total !== events.length) {
    warnings.push("The reported event count differs from the whole-clip total.");
    eventCoverage = "partial";
  }
  if (total === null && left === null && right === null && !events.length) {
    warnings.push("The provider could not determine any of the touch counts.");
  }
  const confidence = Number.isFinite(value.confidence) &&
    value.confidence >= 0 && value.confidence <= 1 ? value.confidence : null;

  return {
    schemaVersion: SCHEMA_VERSION,
    total, left, right, durationSeconds, events, observations, eventCoverage, warnings,
    confidence,
    speed: speeds.includes(value.estimated_speed) ? value.estimated_speed : "uncertain",
    description: typeof value.drill_description === "string" ? value.drill_description : ""
  };
}
