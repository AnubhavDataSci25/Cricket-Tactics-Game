import { chromium } from "playwright";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const out = "phase5-evidence/";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 960 },
    offline: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      "ct-v2",
      JSON.stringify({ version: 0, state: { started: true, first: false } }),
    ),
  );
  // Install before the renderer binds requestAnimationFrame.
  await page.clock.install();
  await page.goto(pathToFileURL(resolve("dist/index.html")).href, {
    timeout: 120000,
  });
  await page.locator(".scene canvas").waitFor({ timeout: 110000 });
  await page.waitForTimeout(1800);
  const session = await page.context().newCDPSession(page);
  const grab = async (path) =>
    fs.writeFileSync(
      path + ".png",
      Buffer.from(
        (await session.send("Page.captureScreenshot", { format: "png" })).data,
        "base64",
      ),
    );
  const select = async (label, v) =>
    page
      .getByLabel(label, { exact: true })
      .selectOption(String(v), { timeout: 5000 });

  await select("Bowler", 7);
  await select("Bowling action", "Fast");
  await page.clock.pauseAt(new Date(Date.now() + 1400));
  await page.evaluate(() => (Math.random = () => 0.3));
  await select("Delivery", 5);
  await page.clock.runFor(64);
  await page.keyboard.press("Space");
  await page.clock.fastForward(1068);
  await page.keyboard.press("Space");
  await page.clock.fastForward(1350);
  await page.clock.runFor(64);
  await page.clock.fastForward(14000);
  await page.clock.runFor(64);
  const skip = page.getByTitle("Skip highlight");
  if (await skip.isVisible()) await skip.click();
  await page.clock.runFor(64);
  const last = await page.evaluate(
    () => JSON.parse(localStorage.getItem("ct-v2")).state.lastBall,
  );
  console.log(last?.name, last?.swing, last?.flight?.air, errors);
  if (!last?.flight || last.variation !== 5 || errors.length)
    throw Error("delivery failed");
  await page.getByTitle("Pitch report").click({ timeout: 5000 });
  await page.clock.runFor(450);
  const info = page.locator(".flightReadout");
  console.log(await info.innerText({ timeout: 5000 }));
  await info.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.clock.runFor(100);
  await grab(out + "flight");
} finally {
  await browser.close();
}
