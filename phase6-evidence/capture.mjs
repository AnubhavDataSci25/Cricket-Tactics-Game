import { chromium } from "playwright";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const out = "phase6-evidence/";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    offline: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      "ct-v2",
      JSON.stringify({ version: 0, state: { started: true, first: true } }),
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
  const clip = {
    ...(await page.locator(".scene canvas").boundingBox()),
    scale: 1,
  };
  const grab = async (path) =>
    fs.writeFileSync(
      path + ".png",
      Buffer.from(
        (await session.send("Page.captureScreenshot", { format: "png", clip }))
          .data,
        "base64",
      ),
    );

  const caught = process.argv.includes("--catch");
  const overarm = process.argv.includes("--throw");
  await page.clock.pauseAt(new Date(Date.now() + 1300));
  await page.evaluate((v) => (Math.random = () => v), caught ? 0.3 : 0.46);
  if (caught) await page.keyboard.press("l");
  await page.keyboard.press("Space");
  await page.clock.fastForward(caught ? 1620 : overarm ? 1550 : 1590);
  await page.keyboard.press("Space");
  await page.clock.fastForward(600);
  await page.clock.runFor(56);
  await page.clock.fastForward(15000);
  await page.clock.runFor(72);
  const save = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("ct-v2")).state);
  const state = await save(),
    read = state.history.at(-1);
  console.log(read?.stop, read?.travel, read?.wicket, errors);
  if (!caught) await page.keyboard.press("h");
  await page.clock.runFor(50);
  const tag = page.locator(".replayTag");
  console.log(
    await tag.innerText({ timeout: 3500 }),
    await page.locator(".replayName").innerText(),
  );
  let now = 50;
  for (const [when, name] of caught
    ? [
        [5700, "tracking"],
        [5850, "catch"],
        [6100, "secure"],
      ]
    : overarm ? [
        [1600, "pickup"],
        [1990, "coil"],
        [2270, "overarm"],
        [2380, "follow"],
      ] : [
        [1010, "launch"],
        [1600, "dive"],
        [2410, "recovery"],
        [3760, "windup"],
        [4050, "throw"],
      ]) {
    await page.clock.fastForward(when - now - 40);
    await page.clock.runFor(40);
    await grab(out + name);
    now = when;
  }
  await page.clock.fastForward(5000);
  await page.clock.runFor(64);
  if (
    errors.length ||
    state.s.balls !== 1 ||
    (await save()).s.balls !== 1 ||
    (await tag.isVisible())
  )
    throw Error("replay check failed " + errors);
} finally {
  await browser.close();
}
