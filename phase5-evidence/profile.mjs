// Run from the project root after npm.cmd run build. Keep the reference
// report intact, and record each new local benchmark in latest.json.
import { chromium } from "playwright";
import fs from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const out = "phase5-evidence/";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    offline: true,
  });
  const errors = [];
  page.on(
    "pageerror",
    (e) => console.log("error", e.message) || errors.push(e.message),
  );
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 160));
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "ct-v2",
      JSON.stringify({ version: 0, state: { started: true, first: false } }),
    );
    const gl = WebGL2RenderingContext.prototype;
    let calls = 0,
      triangles = 0,
      dim;
    for (const name of [
      "drawElements",
      "drawArrays",
      "drawElementsInstanced",
      "drawArraysInstanced",
    ]) {
      const base = gl[name];
      gl[name] = function (...args) {
        calls++;
        const n = name.includes("Elements") ? args[1] : args[2];
        if (args[0] === 4)
          triangles += (n / 3) * (name.endsWith("Instanced") ? args.at(-1) : 1);
        dim = this.drawingBufferWidth;
        return base.apply(this, args);
      };
    }
    window.sample = [];
    function count(t) {
      if (calls && window.active) {
        window.sample.push({
          t,
          calls,
          triangles,
          width: dim,
          delivery: !!document.querySelector(".track"),
          ball: window.active,
        });
      }
      calls = triangles = 0;
      requestAnimationFrame(count);
    }
    requestAnimationFrame(count);
  });
  await page.goto(pathToFileURL(resolve("dist/index.html")).href, {
    timeout: 90000,
  });
  const scene = page.locator(".scene canvas");
  await scene.waitFor({ timeout: 110000 });
  await page.getByLabel("Bowler", { exact: true }).selectOption("7");
  await page.getByLabel("Bowling action", { exact: true }).selectOption("Fast");
  await page.waitForTimeout(8000);
  const hardware = await scene.evaluate((c) => {
    const gl = c.getContext("webgl2");
    return gl.getParameter(
      gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
    );
  });
  const timings = [];
  for (let i = 1; i <= 2; i++) {
    await page.evaluate((i) => {
      Math.random = () => 0.3;
      window.active = i;
    }, i);

    const start = Date.now();
    await page.keyboard.press("Space");
    await page.waitForTimeout(Math.max(0, 1068 - (Date.now() - start)));
    timings.push(Date.now() - start);
    await page.keyboard.press("Space");
    await page.waitForTimeout(1530);
    await page.evaluate(() => (window.active = 0));
    console.log(
      "Delivery",
      i,
      await page.evaluate(() => {
        const a = window.sample.filter(
          (f) => f.ball === window.sample.at(-1).ball && f.delivery,
        );
        const times = a
          .slice(1)
          .map((f, i) => f.t - a[i].t)
          .sort((a, b) => a - b);
        return [
          times.length,
          times[Math.floor(times.length * 0.5)],
          times[Math.floor(times.length * 0.95)],
          times.at(-1),
        ];
      }),
    );
    if (i === 1) {
      await page.waitForTimeout(11000);
      if (await page.getByTitle("Skip highlight").isVisible())
        await page.getByTitle("Skip highlight").click();
      await page
        .getByLabel("Bowling action", { exact: true })
        .selectOption("Sling", { timeout: 10000 });
      await page.waitForTimeout(650);
    }
  }
  const sample = await page.evaluate(() => window.sample);
  const frames = sample.filter((f) => f.delivery);
  const times = frames.flatMap((f, i) =>
    i && frames[i - 1].ball === f.ball ? [f.t - frames[i - 1].t] : [],
  );
  const stats = (a) => {
    a.sort((x, y) => x - y);
    return {
      n: a.length,
      median: a[Math.floor(0.5 * a.length)],
      p95: a[Math.floor(0.95 * a.length)],
      max: a.at(-1),
    };
  };
  const report = {
    hardware,
    chrome: browser.version(),
    timings,
    errors,
    interval: stats(times),
    over20: times.filter((n) => n > 20).length,
    drawCalls: stats(frames.map((f) => f.calls)),
    triangles: stats(frames.map((f) => f.triangles)),
    widths: [...new Set(frames.map((f) => f.width))],
  };
  console.log(report);
  fs.writeFileSync(
    out + "latest.json",
    JSON.stringify({ ...report, sample }, null, 2),
  );
} finally {
  await browser.close();
}

