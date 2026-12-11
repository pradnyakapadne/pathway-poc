export async function requestJson(path, options) {
  const response = await fetch(path, options);
  let data;
  try { data = await response.json(); }
  catch {
    if (response.status === 404 && path.startsWith("/api/")) {
      throw new Error("The running backend is missing this Pathway API route. Restart the backend from this project with npm --prefix server start.");
    }
    throw new Error(`Pathway returned HTTP ${response.status} without a JSON response.`);
  }
  if (!response.ok) {
    throw Object.assign(new Error(data.error || `Pathway request failed (${response.status}).`), {
      statusCode: response.status
    });
  }
  return data;
}

export const runStatuses = {
  queued: "Analysis queued.",
  uploading: "Uploading video to TwelveLabs…",
  processing: "TwelveLabs is processing the video…",
  analyzing: "TwelveLabs is analyzing the video…",
  completed: "TwelveLabs analysis completed successfully.",
  expired: "This run’s saved result has expired."
};

export async function followRun(runId, signal, onStatus) {
  while (!signal.aborted) {
    const run = await requestJson(`/api/runs/${encodeURIComponent(runId)}`, { signal });
    if (signal.aborted) return;
    onStatus(run);
    if (["completed", "failed", "expired"].includes(run.status)) return;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}
