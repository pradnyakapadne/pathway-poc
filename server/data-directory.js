import { createHash } from "node:crypto";
import { join, resolve } from "node:path";

export function dataDirectory(base, apiKey) {
  const namespace = apiKey
    ? createHash("sha256").update(apiKey).digest("hex").slice(0, 32)
    : "unconfigured";
  return resolve(join(base, "accounts", namespace));
}
