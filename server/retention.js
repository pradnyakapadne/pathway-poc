import { readdir, stat, unlink } from "node:fs/promises";
import { join } from "node:path";

const hour = 60 * 60 * 1000;
const day = 24 * hour;

export function retentionSettings(env) {
  function duration(key, fallback, unit) {
    const selected = env[key] === undefined ? fallback : Number(env[key]);
    if (!Number.isFinite(selected) || selected <= 0) throw new Error(`${key} must be positive.`);
    return selected * unit;
  }
  return {
    staging: duration("PATHWAY_STAGING_HOURS", 24, hour),
    footage: duration("PATHWAY_FOOTAGE_DAYS", 30, day),
    results: duration("PATHWAY_RESULTS_DAYS", 90, day)
  };
}

export function createRetention(store, provider, staging, {
  now = Date.now, interval = hour, policy = retentionSettings({})
} = {}) {
  let nextSweep = 0;
  const active = "r.status IN ('queued', 'uploading', 'processing', 'analyzing')";

  async function removeFile(path) {
    try { await unlink(path); return true; }
    catch (error) {
      if (error.code === "ENOENT") return true;
      console.error("Retention could not remove a staged file:", error.code);
      return false;
    }
  }

  return {
    async sweep() {
      const clock = now();
      if (clock < nextSweep) return;
      nextSweep = clock + interval;

      store.db.prepare(`
        UPDATE runs SET result = NULL, status = 'expired', cache_key = NULL, usage = NULL
        WHERE status = 'completed' AND updated_at <= ?
      `).run(clock - policy.results);

      const footage = store.transaction(() => {
        const eligible = store.db.prepare(`
          SELECT id, asset_id FROM videos v WHERE origin = 'pathway' AND asset_id IS NOT NULL
          AND (expired_at IS NOT NULL OR COALESCE(last_used, created_at) <= ?)
          AND NOT EXISTS (SELECT 1 FROM runs r WHERE r.video_id = v.id AND ${active})
        `).all(clock - policy.footage);
        for (const video of eligible) {
          store.db.prepare("UPDATE videos SET expired_at = COALESCE(expired_at, ?) WHERE id = ?")
            .run(clock, video.id);
        }
        return eligible;
      });
      for (const video of footage) {
        try { await provider.removeAsset(video.asset_id); }
        catch (error) {
          if (error.statusCode !== 404) {
            console.error("Retention will retry a provider asset removal:", error.statusCode ?? "network error");
            continue;
          }
        }
        store.updateVideo(video.id, { asset_id: null });
      }

      const staged = store.transaction(() => {
        const candidates = store.db.prepare(`
          SELECT id, staged_path FROM videos v WHERE staged_path IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM runs r WHERE r.video_id = v.id AND ${active})
          AND (asset_id IS NOT NULL OR COALESCE(last_used, created_at) <= ?)
        `).all(clock - policy.staging);
        for (const video of candidates) {
          store.updateVideo(video.id, { staged_path: null });
        }
        return candidates;
      });
      for (const video of staged) await removeFile(video.staged_path);
      const referenced = new Set(store.db.prepare(
        "SELECT staged_path FROM videos WHERE staged_path IS NOT NULL"
      ).all().map((video) => video.staged_path));
      for (const entry of await readdir(staging, { withFileTypes: true })) {
        const path = join(staging, entry.name);
        if (!entry.isFile() || referenced.has(path)) continue;
        const file = await stat(path).catch(() => null);
        if (file && file.mtimeMs <= clock - policy.staging) await removeFile(path);
      }
    }
  };
}
