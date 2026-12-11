import { createReadStream } from "node:fs";
import { extname } from "node:path";
import { TwelvelabsApiClient } from "twelvelabs-js";
import { responseFormat } from "./analysis.js";

export function uploadName(video) {
  return `pathway-${video.id}${extname(video.name).toLowerCase() || ".mp4"}`;
}

export function twelveLabsProvider(apiKey, optionsOverride = {}) {
  const client = new TwelvelabsApiClient({ ...optionsOverride, apiKey });
  const options = { maxRetries: 0, timeoutInSeconds: 30 };
  return {
    upload: (video) => client.assets.create({
      method: "direct", filename: uploadName(video), enableHls: true,
      file: createReadStream(video.staged_path)
    }, { ...options, timeoutInSeconds: 300 }),
    async findUpload(video) {
      const name = uploadName(video);
      const page = await client.assets.list({ filename: name, pageLimit: 20 }, options);
      for await (const asset of page) {
        if (asset.filename === name) return asset;
      }
      return null;
    },
    asset: (id) => client.assets.retrieve(id, options),
    start: (run, video) => client.analyzeAsync.tasks.create({
      customId: run.id, modelName: run.model, prompt: run.prompt,
      video: { type: "asset_id", assetId: video.asset_id },
      responseFormat
    }, { ...options, headers: { "Idempotency-Key": run.id } }),
    task: (id) => client.analyzeAsync.tasks.retrieve(id, options),
    async listAssets(page) {
      const list = await client.assets.list({ page, pageLimit: 30, assetTypes: ["video"] }, options);
      return list.data;
    },
    async listTasks(assetId) {
      const response = await client.analyzeAsync.tasks.list({ assetId, page: 1, pageLimit: 20 }, options);
      return response.data ?? [];
    },
    removeAsset: (id) => client.assets.delete(id, undefined, options)
  };
}
