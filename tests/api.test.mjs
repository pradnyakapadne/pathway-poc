import assert from "node:assert/strict";
import { test } from "node:test";
import { requestJson } from "../src/api.js";

test("an HTML 404 on a library route identifies a missing backend route", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    new Response("<html>Cannot GET /api/videos</html>", { status: 404 }));

  await assert.rejects(requestJson("/api/videos"), {
    message: /missing this Pathway API route.*npm --prefix server start/
  });
});

test("a JSON 404 preserves the backend error and status", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "Run not found." }, { status: 404 }));

  await assert.rejects(requestJson("/api/runs/old"), {
    message: "Run not found.",
    statusCode: 404
  });
});
