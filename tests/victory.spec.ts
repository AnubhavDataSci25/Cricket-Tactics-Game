import { expect, test, type Page } from "@playwright/test";
import { innings } from "../src/engine";

async function loadMatch(
  page: Page,
  firstRuns: number,
  balls: number,
  runs: number,
) {
  const past = { ...innings(), runs: firstRuns, balls: 12 };
  const s = { ...innings(), runs, balls };
  await page.addInitScript(
    (state) =>
      localStorage.setItem("ct-v2", JSON.stringify({ version: 0, state })),
    { started: true, first: false, past, s, sound: false },
  );
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  await expect(page.locator(".scene canvas")).toBeVisible();
}

test("winning six, final replay, trophy and replay keep the final score intact", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await loadMatch(page, 5, 0, 0);
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1500));
  await page.evaluate(() => {
    Math.random = () => 0.3;
  });
  await page.keyboard.press("l");
  await page.getByRole("slider", { name: "Shot power" }).press("End");
  await page.keyboard.press("Space");
  await page.clock.fastForward(1540);
  await page.keyboard.press("Space");
  await page.clock.fastForward(600);
  await page.clock.runFor(50);
  await page.clock.fastForward(13000);
  await page.clock.runFor(50);
  await expect(page.locator(".replayTag")).toContainText("SIX");
  const title = page.locator(".victory-title");
  await expect(title).toHaveCount(0);
  await page.clock.fastForward(6800);
  await page.clock.runFor(50);
  await expect(title).toContainText("Gemini Kings");
  await expect(title).toContainText("10 wickets");
  const score = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("ct-v2")!).state.s);
  const final = await score();
  expect(final.runs).toBe(6);
  await page.clock.fastForward(2050);
  await page.clock.runFor(50);
  await page
    .locator(".scene")
    .screenshot({
      path: "test-results/victory-lift.png",
      animations: "disabled",
    });
  await page.clock.fastForward(2450);
  await page.clock.runFor(50);
  await page
    .locator(".scene")
    .screenshot({
      path: "test-results/victory-xi.png",
      animations: "disabled",
    });
  await page.keyboard.press("Escape");
  await expect(title).toHaveCount(0);
  await page.getByTitle("Replay victory celebration").click();
  await expect(title).toBeVisible();
  await page.clock.fastForward(8400);
  await page.clock.runFor(50);
  await expect(title).toHaveCount(0);
  await expect(page.locator(".scene strong")).toContainText(
    "Gemini Kings won by 10 wickets",
  );
  expect(await score()).toEqual(final);
  expect(errors).toEqual([]);
});

test("CPU defending a one-run win celebrates on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loadMatch(page, 24, 12, 23);
  const title = page.locator(".victory-title");
  await expect(title).toContainText("Claude Fighters");
  await expect(title).toContainText("1 run");
  await page
    .locator(".scene")
    .screenshot({
      path: "test-results/victory-mobile.png",
      animations: "disabled",
    });
  await page.getByTitle("Skip celebration (Esc)").click();
  await expect(title).toHaveCount(0);
  await expect(page.getByTitle("Replay victory celebration")).toBeVisible();
});
test("tie does not award a trophy", async ({ page }) => {
  await loadMatch(page, 24, 12, 24);
  await expect(page.locator(".scene strong")).toContainText("Match tied");
  await expect(page.locator(".victory-title")).toHaveCount(0);
  await expect(page.getByTitle("Replay victory celebration")).toHaveCount(0);
});
