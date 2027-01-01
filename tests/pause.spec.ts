import { test, expect, type Page } from "@playwright/test";
import { resumeMatch, startMatch } from "./setup";

const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("ct-v2")!).state.s);
async function play(page: Page) {
  await page.context().setOffline(true);
  await resumeMatch(page);
  await expect(page.locator(".scene canvas")).toBeVisible();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1400));
  await page.evaluate(() => {
    Math.random = () => 0.3;
  });
  await page.keyboard.press("l");
  await page.getByRole("slider", { name: "Shot power" }).press("End");
  await page.keyboard.press("Space");
}
async function hold(page: Page) {
  const before = await saved(page);
  await page.keyboard.press("Escape");
  const dialog = page.getByRole("dialog", { name: "Match paused" });
  await expect(dialog).toBeVisible();
  await page.clock.fastForward(13000);
  await page.clock.runFor(80);
  await page.clock.fastForward(13000);
  await page.clock.runFor(80);
  expect(await saved(page)).toEqual(before);
  await expect(dialog).toBeVisible();
}
test("pause freezes timing, impact, pursuit and replay, then scores once", async ({
  page,
}) => {
  await play(page);
  await page.clock.fastForward(800);
  await hold(page);
  await page.keyboard.press("Space");
  await page.clock.fastForward(740);
  await page.keyboard.press("Space");
  await page.clock.fastForward(75);
  await hold(page);
  await page.keyboard.press("Escape");
  await page.clock.fastForward(525);
  await page.clock.runFor(50);
  await expect(page.locator(".runbar")).toBeVisible();
  await hold(page);
  await page.getByRole("button", { name: /Resume Match/ }).click();
  await page.clock.fastForward(13000);
  await page.clock.runFor(50);
  expect(await saved(page)).toMatchObject({ balls: 1, runs: 6 });
  await expect(page.locator(".replayTag")).toContainText("SIX");
  await page.getByTitle("Pause (ESC)").click();
  await page.clock.fastForward(10000);
  await page.keyboard.press("Space");
  await page.clock.runFor(32);
  await expect(page.locator(".replayTag")).toContainText("SIX");
  await page.clock.fastForward(13000);
  await page.clock.runFor(50);
  expect(await saved(page)).toMatchObject({ balls: 1, runs: 6 });
});
test("leaving a paused delivery discards it before the next match", async ({
  page,
}) => {
  await play(page);
  await page.clock.fastForward(1540);
  await page.keyboard.press("Space");
  await page.clock.fastForward(75);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Back to Menu" }).click();
  await page.clock.resume();
  await startMatch(page, "Bowl");
  await page.clock.fastForward(15000);
  await page.clock.runFor(64);
  expect(await saved(page)).toMatchObject({ balls: 0, runs: 0 });
  await page.keyboard.press("Space");
  await expect(page.locator(".track")).toBeVisible();
});
