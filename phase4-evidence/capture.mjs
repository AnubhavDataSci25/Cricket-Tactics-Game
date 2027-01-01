import { chromium } from "playwright";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const out = "phase4-evidence/";
const frames = "node_modules/phase4-frames/";
fs.mkdirSync(frames, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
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
  const button = async (name) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 5500 });
  await select("Bowler", 7);
  await select("Bowling action", "Fast");
  await page.clock.pauseAt(new Date(Date.now() + 1400));
  await page.evaluate(() => (Math.random = () => 0.3));
  await grab(out + "controls");
  await button("Action preview");
  for (let i = 0; i < 125; i++) {
    await page.clock.fastForward(42);
    await grab(frames + String(i).padStart(3, "0"));
    if (i % 20 === 0) console.log("frame", i);
  }
  await button("Freeze release");
  await page.clock.runFor(96);
  await grab(out + "release");
  await select("Bowler", 9);
  await select("Bowling action", "Sling");
  await page.clock.runFor(96);
  await grab(out + "sling");
  await select("Bowler", 8);
  await select("Delivery", 6);
  await page.clock.runFor(96);
  await grab(out + "flipper");
  await select("Delivery", 7);
  await button("Round the wicket");
  await page.clock.runFor(96);
  await grab(out + "carrom");
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("ct-v2")).state);
  if ((await saved()).s.balls) throw Error("preview changed score");
  await button("Back to pitch");
  await page.clock.runFor(96);
  await page.keyboard.press("Space");
  await page.clock.fastForward(1068);
  await page.keyboard.press("Space");
  await page.clock.fastForward(143);
  await page.clock.runFor(32);
  await grab(out + "live");
  await page.clock.fastForward(1200);
  await page.clock.runFor(64);
  await page.clock.fastForward(14000);
  await page.clock.runFor(50);
  const s = await saved();
  console.log(
    s.s.balls,
    s.lastBall?.action,
    s.lastBall?.name,
    s.lastBall?.round,
    errors,
  );
  if (
    s.s.balls !== 1 ||
    s.lastBall?.variation !== 7 ||
    !s.lastBall.round ||
    errors.length
  )
    throw Error("delivery check failed");
} finally {
  await browser.close();
}
