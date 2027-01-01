import { chromium } from "playwright";
import fs from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const out = process.argv.includes("--before")
  ? "node_modules/phase7-before/"
  : "phase7-evidence/";
fs.mkdirSync(out, { recursive: true });
const bowler = process.argv.includes("--bowler");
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
  await page.addInitScript(
    (first) =>
      localStorage.setItem(
        "ct-v2",
        JSON.stringify({ version: 0, state: { started: true, first } }),
      ),
    !bowler,
  );
  await page.goto(pathToFileURL(resolve("dist/index.html")).href, {
    timeout: 120000,
  });
  const canvas = page.locator(".scene canvas");
  await canvas.waitFor({ timeout: 100000 });
  await page.waitForTimeout(3800);
  const session = await page.context().newCDPSession(page);
  const clip = { ...(await canvas.boundingBox()), scale: 1 };
  async function snap(name) {
    await page.waitForTimeout(1100);
    fs.writeFileSync(
      out + name + ".png",
      Buffer.from(
        (await session.send("Page.captureScreenshot", { format: "png", clip }))
          .data,
        "base64",
      ),
    );
    console.log(name, errors.slice(0, 2));
  }
  if (bowler)
    await page.getByLabel("Bowler", { exact: true }).selectOption("7");
  else await snap("day");
  await page.getByTitle("Player close-up").click();
  if (bowler)
    await page.getByRole("button", { name: "Freeze release" }).click();
  await snap(bowler ? "leather" : "helmet");
  if (bowler) {
    await page.getByRole("button", { name: "Inspect seam" }).click();
    await snap("seam");
  }
  await page.getByTitle("Switch to night match").click();
  await snap(bowler ? "white-ball" : "helmet-night");
  if (bowler) await page.getByRole("button", { name: "Show bowler" }).click();
  await page.getByTitle("Player close-up").click();
  if (!bowler) await snap("night");
  await page.getByTitle("Switch to day match").click();
  await page.waitForTimeout(500);
  if (errors.length) throw Error(errors.slice(0, 3).join(" "));
} finally {
  await browser.close();
}
