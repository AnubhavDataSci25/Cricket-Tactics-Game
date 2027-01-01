import { chromium } from "playwright";
import fs from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const lite = process.argv.includes("--lite");
const out = "phase8-evidence/";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 950 },
    offline: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || /WebGL: INVALID|shader error/i.test(m.text()))
      errors.push(m.text().slice(0, 450));
  });
  await page.addInitScript((lite) => {
    if (lite) localStorage.setItem("ct-shadows", "projected");
    localStorage.setItem(
      "ct-v2",
      JSON.stringify({ version: 0, state: { started: true, first: true } }),
    );
  }, lite);
  await page.goto(pathToFileURL(resolve("dist/index.html")).href, {
    timeout: 120000,
  });
  const canvas = page.locator(".scene canvas");
  await canvas.waitFor({ timeout: 100000 });
  await page.waitForTimeout(3800);
  const session = await page.context().newCDPSession(page);
  const clip = { ...(await canvas.boundingBox()), scale: 1 };
  async function snap(name) {
    if (!moving) await page.waitForTimeout(800);
    fs.writeFileSync(
      out + (lite ? "lite-" : "") + name + ".png",
      Buffer.from(
        (await session.send("Page.captureScreenshot", { format: "png", clip }))
          .data,
        "base64",
      ),
    );
    console.log(name, errors.slice(0, 2));
  }
  let moving = false;
  await snap("day");
  const rotate = page.getByTitle("Switch camera");
  await rotate.click();
  await snap("side");
  await rotate.click();
  await snap("crease");
  await page.getByTitle("Switch to night match").click();
  await snap("night-crease");
  await rotate.click();
  await snap("night");
  await page.getByTitle("Switch to day match").click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1450));
  await page.evaluate(() => (Math.random = () => 0.46));
  moving = true;
  await page.keyboard.press("Space");
  await page.clock.fastForward(1280);
  await page.clock.runFor(48);
  await snap("release");
  await page.clock.fastForward(264);
  await page.keyboard.press("Space");
  await page.keyboard.press("r");
  await page.clock.fastForward(680);
  await page.clock.runFor(400);
  await snap("chase");
  if (errors.length) throw Error(errors.slice(0, 3).join(" "));
} finally {
  await browser.close();
}
