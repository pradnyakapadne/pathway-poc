import { unlink } from "node:fs/promises";
import { normalizeAnalysis } from "./analysis.js";

export function createRunWorker(store, provider, {
  now = Date.now, interval = 2500, maxAttempts = 5, retention
} = {}) {
  let ticking;
  let timer;
  function setRun(run, fields) {
    store.updateRun(run.id, { updated_at: now(), ...fields });
  }

  function fail(run, message) {
    setRun(run, { status: "failed", error: message, next_check: now() });
  }

  function reschedule(run, fields = {}, delay = interval) {
    setRun(run, { next_check: now() + delay, ...fields });
  }

  async function attachAsset(run, video, asset) {
    if (!asset.id) throw new Error("The provider did not return an asset ID.");
    store.transaction(() => {
      store.updateVideo(video.id, { asset_id: asset.id });
      reschedule(run, { status: "processing", attempts: 0 }, 0);
    });
    if (video.staged_path) {
      try {
        await unlink(video.staged_path);
        store.updateVideo(video.id, { staged_path: null });
      } catch (error) {
        if (error.code === "ENOENT") store.updateVideo(video.id, { staged_path: null });
        else console.error("Staged video cleanup failed:", error.code);
      }
    }
  }

  async function advance(run) {
    const video = store.getVideo(run.video_id);
    if (run.status === "queued") {
      if (video.asset_id) {
        reschedule(run, { status: "processing", attempts: 0 }, 0);
      } else {
        if (!video.staged_path) return fail(run, "The staged video is unavailable.");
        if (video.upload_started_at) {
          reschedule(run, { status: "uploading", attempts: 0 }, 0);
          return;
        }
        // Persist the upload attempt before making a non-idempotent network call.
        store.transaction(() => {
          store.updateVideo(video.id, { upload_started_at: now() });
          setRun(run, { status: "uploading" });
        });
        await attachAsset(run, video, await provider.upload(video));
      }
      return;
    }

    if (run.status === "uploading") {
      if (video.asset_id) {
        reschedule(run, { status: "processing", attempts: 0 }, 0);
        return;
      }
      const asset = await provider.findUpload(video);
      if (asset) await attachAsset(run, video, asset);
      else if (run.attempts >= maxAttempts) {
        fail(run, "The previous upload could not be confirmed. Check the upload in TwelveLabs before trying again.");
      } else {
        reschedule(run, { attempts: run.attempts + 1 }, interval * 2);
      }
      return;
    }

    if (run.status === "processing") {
      const asset = await provider.asset(video.asset_id);
      if (asset.status === "failed") return fail(run, "TwelveLabs could not process the video.");
      if (asset.status !== "ready") return reschedule(run, { attempts: 0 });
      store.updateVideo(video.id, { duration: asset.duration ?? null });
      // The run ID remains the provider idempotency key across retries and restarts.
      const task = await provider.start(run, video);
      if (!task.taskId) throw new Error("The provider did not return a task ID.");
      reschedule(run, { status: "analyzing", task_id: task.taskId, attempts: 0 }, 0);
      return;
    }

    const task = await provider.task(run.task_id);
    if (task.status === "failed" || task.status === "canceled") {
      return fail(run, `TwelveLabs analysis ${task.status}.`);
    }
    if (task.status !== "ready") return reschedule(run, { attempts: 0 });
    if (task.result?.finishReason === "length") return fail(run, "The provider response was truncated.");
    let result;
    try {
      result = normalizeAnalysis(task.result?.data, video.duration);
    } catch (error) {
      return fail(run, error.message);
    }
    setRun(run, {
      status: "completed", result: JSON.stringify(result),
      usage: task.result.usage ? JSON.stringify(task.result.usage) : null,
      attempts: 0, error: null
    });
    store.updateVideo(video.id, { last_used: now() });
  }

  async function work() {
    await retention?.sweep();
    const run = store.nextRun(now());
    if (!run) return false;
    if (now() - run.created_at > 24 * 60 * 60 * 1000) {
      fail(run, "The analysis exceeded its 24-hour recovery window.");
      return true;
    }
    try {
      await advance(run);
    } catch (error) {
      const status = error.statusCode;
      const code = error.body?.code;
      if (code === "workload_allowance_exhausted" || code === "usage_limit_exceeded") {
        fail(run, "TwelveLabs rejected analysis because this API key's account allowance is exhausted.");
        return true;
      }
      if (code === "api_allowed_for_paid_plan" || code === "api_not_allowed") {
        fail(run, "The current TwelveLabs plan does not allow this API operation.");
        return true;
      }
      if (status === 404 && run.status === "processing") {
        store.updateVideo(run.video_id, { expired_at: now(), asset_id: null });
      } else if (status >= 400 && status < 500 && ![408, 429].includes(status) && run.status === "queued") {
        store.updateVideo(run.video_id, { upload_started_at: null });
      }
      const transient = !status || status === 408 || status === 429 || status >= 500;
      if (!transient || run.attempts >= maxAttempts) {
        fail(run, status === 404 ? "The provider asset or task is no longer available." :
          `TwelveLabs could not complete the request.${typeof code === "string" &&
            /^[a-z0-9_]{1,80}$/.test(code) ? ` (${code})` : ""}`);
      } else {
        const attempts = run.attempts + 1;
        reschedule(run, { attempts }, Math.min(60_000, interval * (2 ** attempts)));
      }
    }
    return true;
  }

  function tick() {
    ticking ??= work().finally(() => { ticking = undefined; });
    return ticking;
  }
  return {
    tick,
    start() {
      timer ??= setInterval(() => tick().catch((error) => console.error(error.message)), interval);
      timer.unref();
    },
    async stop() {
      clearInterval(timer);
      timer = undefined;
      await ticking;
    }
  };
}
