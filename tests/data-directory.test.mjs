import assert from "node:assert/strict";
import { basename, join } from "node:path";
import { test } from "node:test";
import { dataDirectory } from "../server/data-directory.js";

test("each provider key has a separate stable data directory", () => {
  const base = join("test", "data");
  const first = dataDirectory(base, "test-credential-1");
  assert.equal(dataDirectory(base, "test-credential-1"), first);
  assert.notEqual(dataDirectory(base, "test-credential-2"), first);
  assert.match(basename(first), /^[0-9a-f]{32}$/);
  assert.equal(basename(dataDirectory(base)), "unconfigured");
});
