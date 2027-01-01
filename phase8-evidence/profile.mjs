// Run from the project root after npm.cmd run build. Keep the reference
// report intact, and record each new local benchmark in latest.json.
import { chromium } from "playwright";
import fs from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const out = "phase8-evidence/";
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
  const trace = process.argv.includes("--trace");
  const night = process.argv.includes("--night");
  const lite = process.argv.includes("--lite");
  await page.addInitScript(
    ({ trace, night, lite }) => {
      if (lite) localStorage.setItem("ct-shadows", "projected");
      localStorage.setItem(
        "ct-v2",
        JSON.stringify({
          version: 0,
          state: { started: true, night, first: true },
        }),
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
            triangles +=
              (n / 3) * (name.endsWith("Instanced") ? args.at(-1) : 1);
          if (calls === 1) dim = this.drawingBufferWidth;
          return base.apply(this, args);
        };
      }
      let work = 0,
        updates = 0,
        compiles = 0,
        uploads = 0;
      if (trace) {
        for (const name of [
          "texImage2D",
          "texSubImage2D",
          "createProgram",
          "bufferData",
          "checkFramebufferStatus",
        ]) {
          const base = gl[name];
          gl[name] = function (...args) {
            if (name === "createProgram") compiles++;
            else uploads++;
            return base.apply(this, args);
          };
        }
        const raf = requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) =>
          raf((t) => {
            const begin = performance.now(),
              draws = calls;
            cb(t);
            if (draws < calls) work += performance.now() - begin;
            else updates += performance.now() - begin;
          });
      }
      window.sample = [];
      function count(t) {
        if (calls && window.active) {
          window.sample.push({
            t,
            calls,
            ...(trace ? { work, updates, uploads, compiles } : {}),
            triangles,
            width: dim,
            fielding: document
              .querySelector(".runbar")
              ?.textContent?.split(" · ")[0]
              ?.slice(0, 28),
            ball: window.active,
          });
        }
        calls = triangles = work = updates = uploads = compiles = 0;
        requestAnimationFrame(count);
      }
      requestAnimationFrame(count);
    },
    { trace, night, lite },
  );
  await page.goto(pathToFileURL(resolve("dist/index.html")).href, {
    timeout: 90000,
  });
  const scene = page.locator(".scene canvas");
  await scene.waitFor({ timeout: 110000 });
  await page.waitForTimeout(8000);
  const hardware = await scene.evaluate((c) => {
    const gl = c.getContext("webgl2");
    return gl.getParameter(
      gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
    );
  });
  const timings = await page.evaluate(async () => {
    Math.random = () => 0.46;
    const hit = () =>
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: " ", code: "Space" }),
      );
    const t = performance.now();
    window.active = 1;
    hit();
    await new Promise((resolve) =>
      setTimeout(resolve, Math.max(0, 1589 - (performance.now() - t))),
    );
    const dt = performance.now() - t;
    hit();
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "r", code: "KeyR" }),
    );
    return [dt];
  });
  const run = page.locator(".runbar");
  await run.waitFor({ timeout: 6500 });
  await run.waitFor({ state: "hidden", timeout: 20000 });
  const sample = await page.evaluate(() => window.sample);
  const frames = sample.filter((f) => f.fielding);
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
    preset: night ? "night" : "day",
    shadowMode: lite ? "projected" : "auto",
    stages: [...new Set(frames.map((f) => f.fielding))],
    hardware,
    chrome: browser.version(),
    timings,
    fps: (1000 * times.length) / times.reduce((sum, t) => sum + t, 0),
    errors,
    interval: stats(times),
    over20: times.filter((n) => n > 20).length,
    drawCalls: stats(frames.map((f) => f.calls)),
    triangles: stats(frames.map((f) => f.triangles)),
    delivery: stats(
      sample
        .slice(1, sample.findIndex((f) => f.fielding) + 1)
        .map((f, i) => f.t - sample[i].t),
    ),
    widths: [...new Set(frames.map((f) => f.width))],
  };
  console.log(report);
  if (trace)
    console.table(
      frames
        .slice(0, 8)
        .map(({ t, work, updates, compiles, uploads, calls }) => ({
          t,
          work,
          updates,
          compiles,
          uploads,
          calls,
        })),
    );
  if (errors.length || !times.length) throw Error("Invalid profile");
  fs.writeFileSync(
    out +
      (trace ? "trace" : lite ? "projected" : night ? "night" : "latest") +
      ".json",
    JSON.stringify({ ...report, sample }, null, 2),
  );
} finally {
  await browser.close();
}
