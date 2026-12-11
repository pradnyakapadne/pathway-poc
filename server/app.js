import express from "express";
import multer from "multer";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, mkdirSync, existsSync } from "node:fs";
import { unlink } from "node:fs/promises";
import { basename, join } from "node:path";
import { MODEL, normalizeAnalysis, PROMPT_VERSION, SCHEMA_VERSION } from "./analysis.js";

async function fingerprint(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

export function createApp({ store, provider, staging, dist, now = Date.now }) {
  const app = express();
  mkdirSync(staging, { recursive: true });
  const upload = multer({ dest: staging, limits: { fileSize: 200 * 1024 * 1024, files: 1 } });
  app.use(express.json());
  app.use("/api", (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

  function publicVideo(video) {
    return {
      id: video.id, name: video.name, durationSeconds: video.duration, origin: video.origin,
      expired: video.expired_at !== null,
      reusable: video.expired_at === null && Boolean(video.asset_id || video.staged_path),
      playbackAvailable: Boolean(video.asset_id && video.expired_at === null)
    };
  }

  function publicRun(run) {
    return {
      id: run.id, video: publicVideo(store.getVideo(run.video_id)), status: run.status,
      prompt: run.prompt, model: run.model, promptVersion: run.prompt_version,
      schemaVersion: run.schema_version, createdAt: run.created_at,
      updatedAt: run.updated_at,
      error: run.error, analysis: run.result ? JSON.parse(run.result) : null,
      usage: run.usage ? JSON.parse(run.usage) : null
    };
  }

  app.get("/api/health", (_req, res) => res.json({
    status: "Backend is running", twelveLabsKeyConfigured: Boolean(provider)
  }));

  app.post("/api/runs", (req, res, next) => {
    if (!provider) return res.status(503).json({ error: "TwelveLabs is not configured." });
    next();
  }, upload.single("video"), async (req, res, next) => {
    let retained = false;
    try {
      const prompt = req.body?.prompt;
      if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 20_000) {
        return res.status(400).json({ error: "Enter an analysis prompt of up to 20,000 characters." });
      }
      if (req.file && !req.file.mimetype.startsWith("video/")) {
        return res.status(400).json({ error: "Choose a video file." });
      }
      const selectedId = req.body?.videoId;
      if (!req.file && typeof selectedId !== "string") {
        return res.status(400).json({ error: "Choose a video file or a library video." });
      }
      const requestId = req.body.requestId;
      if (requestId !== undefined &&
        (typeof requestId !== "string" || !/^[a-zA-Z0-9_-]{16,64}$/.test(requestId))) {
        return res.status(400).json({ error: "Invalid submission ID." });
      }
      const digest = req.file ? await fingerprint(req.file.path) : null;
      const fresh = req.body.force === true || req.body.force === "true";
      const id = randomUUID();
      const timestamp = now();
      let retainOnCommit = false;
      const accepted = store.transaction(() => {
        let video = digest ? store.db.prepare(`
          SELECT * FROM videos WHERE fingerprint = ? AND expired_at IS NULL
        `).get(digest) : store.getVideo(selectedId);
        const previousRequest = requestId && store.db.prepare("SELECT * FROM runs WHERE request_id = ?")
          .get(requestId);
        if (previousRequest) {
          const previousVideo = store.getVideo(previousRequest.video_id);
          const sameClip = digest ? previousVideo.fingerprint === digest : previousVideo.id === selectedId;
          if (!sameClip || previousRequest.prompt !== prompt) {
            return { error: "This submission ID belongs to a different request." };
          }
          return { run: previousRequest, reused: true };
        }
        if (!video && req.file) {
          retainOnCommit = true;
          const createdId = randomUUID();
          store.db.prepare(`
            INSERT INTO videos (id, name, staged_path, fingerprint, created_at, last_used)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(createdId, basename(req.file.originalname), req.file.path, digest, timestamp, timestamp);
          video = store.getVideo(createdId);
        }
        if (!video || video.expired_at !== null) return { error: "The selected video is unavailable." };
        const cacheKey = JSON.stringify([video.id, prompt, MODEL, PROMPT_VERSION, SCHEMA_VERSION]);
        const cached = !fresh && store.db.prepare(`
          SELECT * FROM runs WHERE cache_key = ? AND status <> 'failed'
        `).get(cacheKey);
        if (cached) return { run: cached, reused: true };
        if (req.file && !video.asset_id && !video.staged_path) {
          store.updateVideo(video.id, { staged_path: req.file.path });
          retainOnCommit = true;
          video = store.getVideo(video.id);
        }
        if (!video.asset_id && !video.staged_path) return { error: "Upload this video again to run analysis." };
        store.updateVideo(video.id, { last_used: timestamp });
        store.db.prepare(`
          INSERT INTO runs (id, video_id, prompt, model, prompt_version, schema_version,
            status, created_at, updated_at, next_check, cache_key, request_id)
          VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?)
        `).run(id, video.id, prompt, MODEL, PROMPT_VERSION, SCHEMA_VERSION,
          timestamp, timestamp, timestamp, fresh ? null : cacheKey, requestId ?? null);
        return { run: store.getRun(id), reused: false };
      });
      retained = retainOnCommit;
      if (accepted.error) return res.status(409).json({ error: accepted.error });
      return res.status(accepted.reused ? 200 : 202).json({
        ...publicRun(accepted.run), reused: accepted.reused
      });
    } catch (error) {
      next(error);
    } finally {
      if (req.file && !retained) {
        await unlink(req.file.path).catch((error) => {
          if (error.code !== "ENOENT") console.error("Staged video cleanup failed:", error.code);
        });
      }
    }
  });

  app.get("/api/runs/:id", (req, res) => {
    const run = store.getRun(req.params.id);
    return run ? res.json(publicRun(run)) : res.status(404).json({ error: "Run not found." });
  });
  app.get("/api/runs", (req, res) => {
    res.json(store.listRuns(typeof req.query.videoId === "string" ? req.query.videoId : null).map(publicRun));
  });
  app.get("/api/videos", (_req, res) => res.json(store.listVideos().map(publicVideo)));
  app.get("/api/videos/:id/playback", async (req, res, next) => {
    const video = store.getVideo(req.params.id);
    if (!video) return res.status(404).json({ error: "Video not found." });
    if (video.expired_at !== null) return res.status(410).json({ error: "Video expired." });
    if (!provider || !video.asset_id) return res.json({ url: null, status: "unavailable" });
    try {
      const asset = await provider.asset(video.asset_id);
      const url = asset.hls?.manifestUrl;
      return res.json({
        url: typeof url === "string" && url.startsWith("https://") ? url : null,
        status: asset.hls?.status || "unavailable"
      });
    } catch (error) {
      if (error.statusCode === 404) {
        store.updateVideo(video.id, { expired_at: now(), asset_id: null });
        return res.status(410).json({ error: "Video is no longer available at TwelveLabs." });
      }
      return next(error);
    }
  });

  app.get("/api/provider/videos", async (req, res, next) => {
    if (!provider) return res.status(503).json({ error: "TwelveLabs is not configured." });
    try {
      const page = Number(req.query.page ?? 1);
      if (!Number.isSafeInteger(page) || page < 1) return res.status(400).json({ error: "Invalid page." });
      const assets = await provider.listAssets(page);
      return res.json({
        videos: assets.filter(({ id, status }) => id && status === "ready")
          .map(({ id, filename }) => ({ id, name: filename || id })),
        hasMore: assets.length === 30
      });
    } catch (error) { return next(error); }
  });

  app.post("/api/videos/import", async (req, res, next) => {
    if (!provider) return res.status(503).json({ error: "TwelveLabs is not configured." });
    const { assetId } = req.body || {};
    if (typeof assetId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(assetId)) {
      return res.status(400).json({ error: "Invalid asset ID." });
    }
    try {
      const asset = await provider.asset(assetId);
      if (asset.status !== "ready" || !asset.fileType?.startsWith("video/")) {
        return res.status(409).json({ error: "Only ready video assets can be imported." });
      }
      let video = store.db.prepare("SELECT * FROM videos WHERE asset_id = ? AND expired_at IS NULL").get(assetId);
      if (!video) {
        const id = randomUUID();
        store.db.prepare(`
          INSERT INTO videos (id, name, asset_id, duration, created_at, origin)
          VALUES (?, ?, ?, ?, ?, 'imported')
        `).run(id, asset.filename || assetId, assetId, asset.duration ?? null, now());
        video = store.getVideo(id);
      }
      const counts = { importedRuns: 0, skippedRuns: 0 };
      try {
        for (const summary of await provider.listTasks(assetId)) {
          if (summary.status !== "ready" || store.db.prepare("SELECT 1 FROM runs WHERE task_id = ?").get(summary.taskId)) continue;
          const task = await provider.task(summary.taskId);
          let result;
          try {
            if (task.result?.finishReason === "length") throw new Error("truncated");
            result = normalizeAnalysis(task.result?.data, video.duration);
          } catch {
            counts.skippedRuns++;
            continue;
          }
          const completed = task.completedAt?.getTime() ?? now();
          store.db.prepare(`
            INSERT INTO runs (id, video_id, prompt, model, prompt_version, schema_version,
              status, task_id, result, created_at, updated_at, next_check)
            SELECT ?, ?, ?, 'Imported', 0, ?, 'completed', ?, ?, ?, ?, ?
            WHERE NOT EXISTS (SELECT 1 FROM runs WHERE task_id = ?)
          `).run(randomUUID(), video.id, task.requestParams?.prompt ?? task.requestParams?.promptV2?.inputText ??
            "Imported analysis", SCHEMA_VERSION, task.taskId, JSON.stringify(result),
          task.createdAt?.getTime() ?? completed, now(), now(), task.taskId);
          counts.importedRuns++;
        }
      } catch {
        counts.importWarning = "The video was imported. Its provider run history could not be fully retrieved.";
      }
      return res.json({ video: publicVideo(video), ...counts });
    } catch (error) {
      if (error.statusCode === 404) return res.status(404).json({ error: "Asset not found in this account." });
      return next(error);
    }
  });
  app.use("/api", (_req, res) => res.status(404).json({ error: "API route not found." }));

  if (dist && existsSync(join(dist, "index.html"))) {
    app.use(express.static(dist));
    app.get("/", (_req, res) => res.sendFile(join(dist, "index.html")));
  }
  app.use((error, _req, res, _next) => {
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === "LIMIT_FILE_SIZE";
      return res.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? "The video exceeds 200 MB." : "Invalid video upload."
      });
    }
    console.error("Pathway request failed:", error.message);
    res.status(500).json({ error: "Pathway could not complete the request." });
  });
  return app;
}
