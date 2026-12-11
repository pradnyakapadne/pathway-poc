import dotenv from "dotenv";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { twelveLabsProvider } from "./provider.js";
import { openRunStore } from "./run-store.js";
import { createRunWorker } from "./run-worker.js";
import { createRetention, retentionSettings } from "./retention.js";
import { dataDirectory } from "./data-directory.js";

const root = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(root, ".env") });

const apiKey = process.env.TWELVELABS_API_KEY?.trim();
const data = dataDirectory(process.env.PATHWAY_DATA_DIR || join(root, "data"), apiKey);
mkdirSync(data, { recursive: true });
const store = openRunStore(join(data, "pathway.sqlite"));
const provider = apiKey ? twelveLabsProvider(apiKey) : null;
const staging = join(data, "uploads");
const retention = provider && createRetention(store, provider, staging, {
  policy: retentionSettings(process.env)
});
const worker = provider && createRunWorker(store, provider, { retention });
const app = createApp({ store, provider, staging, dist: join(root, "../dist") });

const port = Number(process.env.PORT || 5000);
const host = process.env.PATHWAY_HOST || "127.0.0.1";
const server = app.listen(port, host, () => {
  console.log(`Pathway backend running at http://${host}:${port}`);
  worker?.start();
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    server.close(async () => {
      try { await worker?.stop(); }
      finally { store.close(); }
    });
  });
}
