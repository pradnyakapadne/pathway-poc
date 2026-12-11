import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtemp, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createApp } from "../server/app.js";
import { openRunStore } from "../server/run-store.js";
import { createRunWorker } from "../server/run-worker.js";
import { createRetention } from "../server/retention.js";
import { twelveLabsProvider } from "../server/provider.js";

test("async submission is durable across ambiguous upload, task retry and restart", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "pathway-runs-"));
  const database = join(dir, "runs.sqlite");
  const staging = join(dir, "uploads");
  let now = 10_000;
  let store = openRunStore(database);
  const uploads = [], starts = [], retrievals = [];
  const provider = {
    async upload(video) { uploads.push(video.id); throw new Error("Upload response lost"); },
    async findUpload() { return { id: "asset-1" }; },
    async asset() { return { status: "ready", duration: 10 }; },
    async start(run) {
      starts.push(run.id);
      if (starts.length === 1) throw new Error("Task response lost");
      return { taskId: "task-1" };
    },
    async task(id) {
      retrievals.push(id);
      return { status: "ready", result: { data: {
        total_touches: 0, left_foot_touches: 0, right_foot_touches: 0, events: [],
        event_coverage: "complete"
      } } };
    }
  };
  const server = createApp({ store, provider, staging, now: () => now }).listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    store.close();
    await rm(dir, { recursive: true, force: true });
  });
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  const invalid = await fetch(`${origin}/api/runs`, { method: "POST", body: new FormData() });
  assert.equal(invalid.status, 400);
  const form = new FormData();
  form.append("video", new Blob(["fixture"], { type: "video/webm" }), "clip.webm");
  form.append("prompt", "Count touches");
  const response = await fetch(`${origin}/api/runs`, { method: "POST", body: form });
  assert.equal(response.status, 202);
  const queued = await response.json();
  assert.equal(queued.status, "queued");
  assert.equal(uploads.length, 0);
  const worker = () => createRunWorker(store, provider, { now: () => now, interval: 10 });
  await worker().tick();
  assert.equal(store.getRun(queued.id).status, "uploading");

  await new Promise((resolve) => server.close(resolve));
  store.close();
  store = openRunStore(database);
  now += 100;
  await worker().tick();
  assert.deepEqual(uploads, [queued.video.id]);
  assert.equal(store.getVideo(queued.video.id).asset_id, "asset-1");
  assert.deepEqual(await readdir(staging), []);
  await worker().tick();
  assert.equal(store.getRun(queued.id).status, "processing");
  now += 100;
  await worker().tick();
  assert.deepEqual(starts, [queued.id, queued.id]);
  assert.equal(store.getRun(queued.id).task_id, "task-1");
  store.close();
  store = openRunStore(database);
  await worker().tick();
  assert.deepEqual(retrievals, ["task-1"]);
  assert.equal(store.getRun(queued.id).status, "completed");
  assert.equal(JSON.parse(store.getRun(queued.id).result).total, 0);
});

test("deduplicates concurrent uploads, reuses results, imports existing runs and expires only owned footage", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "pathway-library-"));
  const staging = join(dir, "uploads");
  const store = openRunStore(join(dir, "runs.sqlite"));
  let now = 1000;
  const uploaded = [], started = [], removed = [];
  const analysis = { total_touches: 1, left_foot_touches: 1, right_foot_touches: 0 };
  const provider = {
    async upload(video) { uploaded.push(video.id); return { id: "pathway-asset" }; },
    async asset(id) { return {
      id, duration: 10, status: "ready", fileType: "video/mp4",
      filename: `${id}.mp4`, hls: { status: "ready", manifestUrl: "https://example.test/playlist.m3u8" }
    }; },
    async start(run) { started.push(run.id); return { taskId: run.id }; },
    async task(id) { return { taskId: id, status: "ready", result: { data: analysis } }; },
    async listAssets() { return [{ id: "external-asset", filename: "external.mp4", status: "ready" }]; },
    async listTasks() { return [{ status: "ready", taskId: "historical" }]; },
    async removeAsset(id) { removed.push(id); }
  };
  const server = createApp({ store, provider, staging, now: () => now }).listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    store.close();
    await rm(dir, { recursive: true, force: true });
  });
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  async function send(path, body) {
    const response = await fetch(origin + path, {
      method: body ? "POST" : "GET",
      headers: body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {},
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined
    });
    assert.ok(response.ok, `HTTP ${response.status} on ${path}`);
    return response.json();
  }
  const upload = (filename) => {
    const form = new FormData();
    form.append("video", new Blob(["same video"], { type: "video/mp4" }), filename);
    form.append("prompt", "Count");
    return send("/api/runs", form);
  };
  const [first, duplicate] = await Promise.all([upload("original.mp4"), upload("renamed.mp4")]);
  assert.equal(first.id, duplicate.id);
  assert.equal(store.listVideos().length, 1);
  assert.equal((await readdir(staging)).length, 1);
  const worker = createRunWorker(store, provider, { now: () => now, interval: 1 });
  for (let step = 0; step < 4; step++) await worker.tick();
  assert.equal((await send(`/api/runs/${first.id}`)).analysis.total, 1);
  assert.equal(uploaded.length, 1);
  assert.equal(started.length, 1);
  const saved = await send("/api/runs", { videoId: first.video.id, prompt: "Count" });
  assert.equal(saved.reused, true);
  assert.equal(saved.id, first.id);
  const force = { videoId: first.video.id, prompt: "Count", force: true, requestId: "same-retry-key-012345" };
  const rerun = await send("/api/runs", force);
  assert.notEqual(rerun.id, first.id);
  assert.equal((await send("/api/runs", force)).id, rerun.id);
  assert.equal((await send(`/api/videos/${first.video.id}/playback`)).status, "ready");
  const external = await send("/api/provider/videos");
  assert.equal(external.videos[0].id, "external-asset");
  const imported = await send("/api/videos/import", { assetId: external.videos[0].id });
  assert.equal(imported.importedRuns, 1);
  assert.equal((await send("/api/videos/import", { assetId: external.videos[0].id })).importedRuns, 0);
  const retention = createRetention(store, provider, staging, {
    now: () => now, interval: 1, policy: { staging: 20, footage: 100, results: 500 }
  });
  now += 200;
  await retention.sweep();
  assert.deepEqual(removed, [], "an active rerun protects its video");
  for (let step = 0; step < 4; step++) await worker.tick();
  assert.equal(uploaded.length, 1);
  assert.equal(started.length, 2);
  now += 101;
  await retention.sweep();
  assert.deepEqual(removed, ["pathway-asset"]);
  assert.equal((await send(`/api/runs/${first.id}`)).analysis.total, 1);
  assert.equal(store.getVideo(imported.video.id).asset_id, "external-asset");
  now += 500;
  await retention.sweep();
  assert.equal((await send(`/api/runs/${first.id}`)).status, "expired");
});

test("installed TwelveLabs SDK sends the asset and idempotency header on async task creation", async (t) => {
  const requests = [];
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    requests.push({
      path: request.url, method: request.method, headers: request.headers,
      content: chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null
    });
    response.setHeader("Content-Type", "application/json");
    if (request.method === "POST") {
      response.statusCode = 202;
      response.end(JSON.stringify({ task_id: "task-wire", status: "pending" }));
    } else {
      response.end(JSON.stringify({
        task_id: "task-wire", status: "ready", created_at: "2026-12-09T00:00:00Z",
        result: {
          generation_id: "generation-wire", data: '{"total_touches":0}', finish_reason: "stop",
          usage: { output_tokens: 12 }
        }
      }));
    }
  }).listen(0, "127.0.0.1");
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); });
  await once(server, "listening");
  const provider = twelveLabsProvider("local-test-placeholder", {
    baseUrl: `http://127.0.0.1:${server.address().port}/v1.3`
  });
  const task = await provider.start({ id: "pathway-run-test", model: "pegasus1.6", prompt: "Count" }, {
    asset_id: "asset-wire"
  });
  assert.equal(task.taskId, "task-wire");
  assert.equal((await provider.task(task.taskId)).result.finishReason, "stop");
  assert.equal(requests[0].path, "/v1.3/analyze/tasks");
  assert.equal(requests[0].headers["idempotency-key"], "pathway-run-test");
  assert.equal(requests[0].content.video.asset_id, "asset-wire");
  assert.equal(requests[0].content.response_format.type, "json_schema");
  assert.equal(requests[1].path, "/v1.3/analyze/tasks/task-wire");
});

test("a provider allowance rejection leaves a reusable asset and stops retries", async () => {
  const store = openRunStore(":memory:");
  let submissions = 0;
  try {
    store.db.exec(`
      INSERT INTO videos (id, name, asset_id, created_at) VALUES ('clip', 'clip.webm', 'asset', 1000);
      INSERT INTO runs (id, video_id, prompt, model, prompt_version, schema_version, status,
        created_at, updated_at, next_check) VALUES ('run', 'clip', 'Count', 'pegasus1.6',
        1, 1, 'queued', 1000, 1000, 1000);
    `);
    const worker = createRunWorker(store, {
      async asset() { return { status: "ready", duration: 10 }; },
      async start() {
        submissions++;
        throw Object.assign(new Error("Allowance exhausted"), {
          statusCode: 422, body: { code: "workload_allowance_exhausted" }
        });
      }
    }, { now: () => 1000, interval: 1 });
    await worker.tick();
    await worker.tick();
    assert.equal(await worker.tick(), false);
    assert.equal(submissions, 1);
    assert.equal(store.getVideo("clip").asset_id, "asset");
    assert.equal(store.getRun("run").status, "failed");
    assert.match(store.getRun("run").error, /allowance is exhausted/);
  } finally {
    store.close();
  }
});
