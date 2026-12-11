import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { build } from "vite";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PATHWAY_PLAYWRIGHT || "playwright");

test("the dashboard preserves results across interactions and spaces timeline intervals inside one scrollable card", async () => {
  const output = await build({ build: { write: false }, logLevel: "error" });
  const files = new Map(output.output.map((file) => [
    `/${file.fileName}`, file.type === "asset" ? file.source : file.code
  ]));
  const browser = await chromium.launch({
    executablePath: process.env.PATHWAY_BROWSER || undefined
  });

  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      // Simulate a server response that arrives even after the client aborts.
      window.mockAnalyses = [];
      const fetchOriginal = window.fetch.bind(window);
      window.fetch = (input, options) => {
        if (input === "/api/runs" && options?.method === "POST") {
          return new Promise((resolve) => window.mockAnalyses.push({ resolve, options }));
        }
        const savedVideo = { id: "saved-video", name: "second.webm", reusable: true, durationSeconds: 10.5 };
        if (input === "/api/videos") return Promise.resolve(Response.json([savedVideo]));
        if (String(input).startsWith("/api/runs?")) return Promise.resolve(Response.json([
          { id: "0", status: "completed", createdAt: 1, model: "pegasus1.6", prompt: "Older run" },
          { id: "1", status: "completed", createdAt: 2, model: "pegasus1.6", prompt: "Current run" }
        ]));
        if (String(input).startsWith("/api/runs/")) {
          const index = Number(input.split("/").pop());
          const total = index === 0 ? 99 : 8;
          return Promise.resolve(Response.json({
            status: "completed", video: savedVideo,
            analysis: {
              total, left: 1, right: total - 1, durationSeconds: 10.5,
              events: [{ timeSeconds: 0.2, foot: "left", type: "touch" },
                { timeSeconds: 5, foot: "right", type: "touch", note: "Outside of the right foot" },
                { timeSeconds: 6, foot: "unknown", type: "touch" },
                ...(index === 0 ? [3.1, 1.2, 4.3, 1.7, 2.4, 3.8].map((timeSeconds, touch) => ({
                  timeSeconds, foot: touch % 2 ? "left" : "right", type: "touch"
                })) : [])],
              observations: [{ timeSeconds: 5.1, phase: "Turn", visibility: "occluded" }],
              warnings: [], eventCoverage: "partial", speed: "uncertain", confidence: null
            }
          }));
        }
        return fetchOriginal(input, options);
      };
    });
    await page.route("http://pathway.test/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      const filename = path === "/" ? "/index.html" : path;
      const contentType = filename.endsWith(".js")
        ? "text/javascript" : filename.endsWith(".css") ? "text/css" : "text/html";
      await route.fulfill({ status: 200, contentType, body: files.get(filename) });
    });
    await page.goto("http://pathway.test/");
    const file = page.locator('input[type="file"]');
    const submit = page.getByRole("button", { name: "Submit", exact: true });
    const frameBytes = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const context = canvas.getContext("2d");
      context.fillStyle = "green";
      context.fillRect(0, 0, 64, 64);
      return canvas.toDataURL("image/webp", 0.8).split(",")[1];
    });
    const webp = Buffer.from(frameBytes, "base64");
    const chunk = webp.indexOf("VP8 ", 12);
    assert.ok(chunk >= 12);
    const frame = webp.subarray(chunk + 8, chunk + 8 + webp.readUInt32LE(chunk + 4));
    // Wrap one generated VP8 keyframe in a two-frame WebM playback fixture.
    const element = (id, ...parts) => {
      const content = Buffer.concat(parts);
      const size = Buffer.alloc(2);
      size.writeUInt16BE(0x4000 | content.length);
      return Buffer.concat([Buffer.from(id, "hex"), size, content]);
    };
    const clipBytes = Buffer.concat([
      Buffer.from("1a45dfa39f4286810142f7810142f2810442f381084282847765626d4287810242858102", "hex"),
      element("18538067",
        element("1549a966", Buffer.from("2ad7b1830f424044898446424800", "hex")),
        element("1654ae6b", element("ae", Buffer.from("d7810173c581018381018685565f565038e086b08140ba8140", "hex"))),
        element("1f43b675", Buffer.from("e78100", "hex"),
          element("a3", Buffer.from([0x81, 0, 0, 0x80]), frame),
          element("a3", Buffer.from([0x81, 0x27, 0x10, 0x80]), frame))
      )
    ]);

    async function select(name) {
      await file.setInputFiles({ name, mimeType: "video/webm", buffer: Buffer.from(clipBytes) });
    }

    async function finish(index) {
      await page.evaluate((index) => {
        window.mockAnalyses[index].resolve(Response.json({ id: String(index) }, { status: 202 }));
      }, index);
    }

    await select("first.webm");
    await submit.click();
    assert.equal(await file.isDisabled(), true);
    await page.getByRole("button", { name: "Clear session" }).click();
    await select("second.webm");
    await submit.click();
    await finish(0);
    assert.equal(await page.getByRole("button", { name: "Analyzing…" }).isDisabled(), true);
    await finish(1);
    await page.getByText("TwelveLabs analysis completed successfully.").waitFor();
    assert.deepEqual(await page.getByRole("list", { name: "Timeline markers" }).locator("li").allTextContents(),
      ["Left foot", "Right foot"]);
    const manual = page.getByLabel("Manually counted total touches");
    await manual.fill("0");
    assert.equal(await page.getByText("TOUCH DIFFERENCE", { exact: true }).count(), 1);
    assert.equal(await page.getByText("Relative count error", { exact: true }).count(), 1);
    await manual.fill("8");
    const playback = page.locator("video");
    await playback.evaluate(async (video) => {
      try { await video.play(); } catch (error) {
        throw new Error(`${error.message} ${video.error?.message ?? ""}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
      video.pause();
    });
    const playbackPosition = await playback.evaluate((video) => video.currentTime);
    assert.ok(playbackPosition > 0);

    const combined = page.locator(".enhanced-chart").filter({
      has: page.getByRole("heading", { name: /Touch count.*combined/ })
    });
    await combined.getByRole("button", { name: "Bar" }).click();
    await combined.getByRole("button", { name: "Line" }).click();
    await combined.getByRole("button", { name: "Bar" }).click();
    const graphView = page.getByLabel("Graph view");
    await graphView.selectOption("separate");
    assert.equal(await combined.count(), 0);
    await graphView.selectOption("combined");
    assert.equal(await combined.getByRole("button", { name: "Bar" }).getAttribute("aria-pressed"), "true");
    await graphView.selectOption("all");
    assert.equal(await manual.inputValue(), "8");
    assert.equal(await playback.evaluate((video) => video.currentTime), playbackPosition);
    assert.equal(await page.getByText("100.00%", { exact: true }).count(), 1);
    const leftTouch = page.getByRole("button", { name: "0:00.2 · left foot" });
    const interval = page.getByRole("group", { name: "Interval 0:05 to 0:10" });
    await interval.hover();
    const tooltip = page.getByRole("tooltip");
    await tooltip.getByText("0:05 to 0:10", { exact: true }).waitFor();
    await tooltip.getByRole("row", { name: "Right foot 1 1" }).waitFor();
    await tooltip.getByRole("row", { name: "Total 2 3" }).waitFor();
    assert.deepEqual(await tooltip.getByRole("rowheader").allTextContents(), ["Total", "Left foot", "Right foot"]);
    assert.equal(await playback.evaluate((video) => video.currentTime), playbackPosition);
    const rightTouch = page.getByRole("button", { name: "0:05 · right foot" });
    const unattributedTouch = page.getByRole("button", { name: "0:06 · Touch" });
    assert.equal(await leftTouch.evaluate((button) => getComputedStyle(button, "::before").backgroundColor), "rgb(196, 92, 10)");
    assert.equal(await rightTouch.evaluate((button) => getComputedStyle(button, "::before").backgroundColor), "rgb(35, 99, 191)");
    assert.equal(await leftTouch.textContent(), "0:00.2");
    assert.equal(await rightTouch.textContent(), "0:05");
    const axis = await page.locator(".timeline-axis").first().boundingBox();
    const axisCenter = axis.y + axis.height / 2;
    const markerVisualCenter = (marker) => marker.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const offset = Number.parseFloat(getComputedStyle(element).getPropertyValue("--timeline-marker-hit-offset"));
      return bounds.top + bounds.height / 2 - offset;
    });
    const leftPosition = await leftTouch.boundingBox();
    const rightPosition = await rightTouch.boundingBox();
    assert.ok(Math.abs(await markerVisualCenter(leftTouch) - axisCenter) <= 1);
    assert.ok(Math.abs(await markerVisualCenter(rightTouch) - axisCenter) <= 1);
    const nextTouchPosition = await unattributedTouch.boundingBox();
    assert.ok(nextTouchPosition.x > rightPosition.x);
    await rightTouch.hover();
    await tooltip.getByText("Outside of the right foot").waitFor();
    await page.getByRole("img", { name: "0:05.1 · Turn" }).hover();
    await tooltip.getByText("Visibility: occluded").waitFor();
    assert.equal(await playback.evaluate((video) => video.currentTime), playbackPosition);
    await page.mouse.move(1, 1);
    await page.getByRole("group", { name: "Interval 0:10 to 0:10.5" }).focus();
    await tooltip.getByText("0:10 to 0:10.5", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await tooltip.waitFor({ state: "hidden" });
    await rightTouch.click();
    await page.waitForFunction(() => Math.abs(document.querySelector("video").currentTime - 5) < 0.05);
    assert.deepEqual(await page.evaluate(() => window.mockAnalyses.map(
      ({ options }) => [options.body.get("video").name, options.signal.aborted]
    )), [["first.webm", true], ["second.webm", false]]);
    await page.reload();
    await page.getByText("TwelveLabs analysis completed successfully.").waitFor();
    await page.getByLabel("Run history").getByRole("option", { name: /Current run/ })
      .waitFor({ state: "attached" });
    assert.equal(await page.getByLabel("Run history").inputValue(), "1");
    await page.getByLabel("Run history").selectOption("0");
    await page.getByRole("heading", { name: "Cumulative touch timeline" }).waitFor();
    assert.equal(await page.getByLabel("Run history").inputValue(), "0");
    assert.equal(await page.evaluate(() => window.mockAnalyses.length), 0);

    const controls = page.locator(".controls");
    const results = page.getByRole("region", { name: "Football Performance Overview" });
    await page.setViewportSize({ width: 1280, height: 540 });
    const chartCards = page.locator(".charts-grid > .chart-card");
    const frequency = chartCards.filter({ has: page.getByRole("heading", { name: "Movement Speed & Touch Frequency" }) });
    const agreement = chartCards.filter({ has: page.getByRole("heading", { name: "Touch count agreement" }) });
    const frequencyBox = await frequency.boundingBox();
    const agreementBox = await agreement.boundingBox();
    assert.ok(frequencyBox.x < agreementBox.x);
    assert.equal(frequencyBox.y, agreementBox.y);
    assert.equal(frequencyBox.width, agreementBox.width);
    assert.equal(frequencyBox.height, agreementBox.height);

    await page.evaluate(() => window.scrollTo(0, 0));
    const controlsAtTop = await controls.boundingBox();
    const resultsAtTop = await results.boundingBox();
    assert.ok(controlsAtTop.height > 540);
    await page.mouse.move(resultsAtTop.x + resultsAtTop.width / 2, resultsAtTop.y + 100);
    await page.mouse.wheel(0, Math.ceil(controlsAtTop.y + controlsAtTop.height - 540 + 120));
    await page.waitForFunction(() =>
      Math.abs(document.querySelector(".controls").getBoundingClientRect().bottom - (innerHeight - 16)) < 1);
    const pinnedControls = await controls.boundingBox();
    const scrolledResults = await results.boundingBox();
    assert.ok(scrolledResults.y < resultsAtTop.y);
    const submitBox = await submit.boundingBox();
    assert.ok(submitBox.y >= 0 && submitBox.y + submitBox.height <= 540);

    await page.mouse.move(controlsAtTop.x + 25, 150);
    await page.mouse.wheel(0, -60);
    await page.waitForFunction((previousY) =>
      document.querySelector(".results-area").getBoundingClientRect().y > previousY, scrolledResults.y);
    assert.equal((await controls.boundingBox()).y, pinnedControls.y);
    await page.mouse.wheel(0, -5000);
    await page.waitForFunction(() => window.scrollY === 0);
    assert.equal((await controls.boundingBox()).y, controlsAtTop.y);

    for (const panel of [controls, results]) {
      assert.equal(await panel.evaluate((element) => element.scrollTop), 0);
      assert.equal(await panel.evaluate((element) => getComputedStyle(element).overflowY), "visible");
    }

    await page.setViewportSize({ width: 390, height: 720 });
    assert.ok((await frequency.boundingBox()).y < (await agreement.boundingBox()).y);
    const timeline = page.getByRole("region", { name: "Scrollable video timeline" });
    assert.equal(await timeline.getByRole("group").count(), 3);
    const timelineLayout = await timeline.locator(".timeline-chart").evaluate((chart) => ({
      outerCardCount: document.querySelectorAll(".cumulative-timeline").length,
      milestoneCenters: [...chart.querySelectorAll(".timeline-milestone")].map((milestone) => {
        const bounds = milestone.getBoundingClientRect();
        return bounds.left + bounds.width / 2;
      }),
      milestoneBorders: [...chart.querySelectorAll(".timeline-milestone")].map(
        (milestone) => getComputedStyle(milestone).borderWidth
      )
    }));
    assert.equal(timelineLayout.outerCardCount, 1);
    assert.ok(timelineLayout.milestoneCenters[1] - timelineLayout.milestoneCenters[0] > 300);
    assert.ok(timelineLayout.milestoneCenters[2] - timelineLayout.milestoneCenters[1] > 150);
    assert.ok(timelineLayout.milestoneBorders.every((border) => border === "0px"));
    assert.deepEqual(await timeline.getByRole("button").evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("aria-label").split(" · ")[0])
    ), ["0:00.2", "0:01.2", "0:01.7", "0:02.4", "0:03.1", "0:03.8", "0:04.3", "0:05", "0:06"]);
    await timeline.evaluate((rail) => { rail.scrollLeft = rail.scrollWidth; });
    assert.ok(await timeline.evaluate((rail) => rail.scrollLeft > 0));
    assert.equal(await controls.evaluate((aside) => getComputedStyle(aside).position), "static");
    assert.ok((await controls.boundingBox()).y < (await results.boundingBox()).y);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth));
    assert.equal(await results.evaluate((section) => section.scrollHeight > section.clientHeight), false);
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight));
  } finally {
    await browser.close();
  }
});
