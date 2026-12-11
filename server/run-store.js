import { DatabaseSync } from "node:sqlite";

export function openRunStore(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS videos (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, staged_path TEXT, asset_id TEXT,
      duration REAL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY, video_id TEXT NOT NULL REFERENCES videos(id),
      prompt TEXT NOT NULL, model TEXT NOT NULL, prompt_version INTEGER NOT NULL,
      schema_version INTEGER NOT NULL, status TEXT NOT NULL, task_id TEXT,
      result TEXT, error TEXT, attempts INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, next_check INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS run_due ON runs(status, next_check);
    CREATE INDEX IF NOT EXISTS run_history ON runs(video_id, created_at);
  `);
  function addColumns(table, columns) {
    const current = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(({ name }) => name));
    for (const [name, type] of Object.entries(columns)) {
      if (!current.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
    }
  }
  addColumns("videos", {
    fingerprint: "TEXT", origin: "TEXT NOT NULL DEFAULT 'pathway'", last_used: "INTEGER",
    expired_at: "INTEGER", upload_started_at: "INTEGER"
  });
  addColumns("runs", { cache_key: "TEXT", request_id: "TEXT", usage: "TEXT" });
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS active_video_hash ON videos(fingerprint)
      WHERE fingerprint IS NOT NULL AND expired_at IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS provider_asset ON videos(asset_id) WHERE asset_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS run_request ON runs(request_id) WHERE request_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS current_cached_run ON runs(cache_key)
      WHERE cache_key IS NOT NULL AND status <> 'failed';
  `);

  // Field names in these updates are exclusively supplied by the worker.
  function update(table, id, fields) {
    const assignments = Object.keys(fields).map((field) => `${field} = ?`).join(", ");
    db.prepare(`UPDATE ${table} SET ${assignments} WHERE id = ?`)
      .run(...Object.values(fields), id);
  }

  function transaction(action) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = action();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  return {
    db,
    transaction,
    getVideo: (id) => db.prepare("SELECT * FROM videos WHERE id = ?").get(id),
    getRun: (id) => db.prepare("SELECT * FROM runs WHERE id = ?").get(id),
    listVideos: () => db.prepare("SELECT * FROM videos ORDER BY created_at DESC").all(),
    listRuns: (videoId) => videoId
      ? db.prepare("SELECT * FROM runs WHERE video_id = ? ORDER BY created_at DESC, rowid DESC").all(videoId)
      : db.prepare("SELECT * FROM runs ORDER BY created_at DESC, rowid DESC").all(),
    nextRun: (now) => db.prepare(`
      SELECT * FROM runs WHERE status IN ('queued', 'uploading', 'processing', 'analyzing')
      AND next_check <= ? ORDER BY next_check, rowid LIMIT 1
    `).get(now),
    updateVideo: (id, fields) => update("videos", id, fields),
    updateRun: (id, fields) => update("runs", id, fields),
    close: () => db.close()
  };
}
