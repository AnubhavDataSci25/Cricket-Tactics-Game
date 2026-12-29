import { expect, test } from "@playwright/test";
import { resumeMatch, startMatch } from "./setup";

test("menu music plays offline, remembers mute and stops for a match", async ({
  page,
}) => {
  await page.context().setOffline(true);
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  const music = page.getByRole("button", { name: "Menu music" });
  const track = page.locator(".landing audio");
  await page.locator(".step-tab").filter({ hasText: "Match" }).click();
  await expect
    .poll(() =>
      track.evaluate(
        (el: HTMLAudioElement) => el.loop && el.currentTime > 0 && !el.paused,
      ),
    )
    .toBe(true);
  await page.screenshot({ path: "test-results/menu-music.png" });
  await music.click();
  await expect(track).toHaveJSProperty("paused", true);
  await page.reload();
  await expect(music).toHaveAttribute("aria-pressed", "false");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(track).toHaveJSProperty("paused", true);
  await music.click();
  await expect(track).toHaveJSProperty("paused", false);
  const player = await track.elementHandle();
  await startMatch(page, "Bat");
  await expect(track).toHaveCount(0);
  expect(await player!.evaluate((el: HTMLAudioElement) => el.paused)).toBe(
    true,
  );
});

test("choose a scoring sector on mobile and desktop and play through cover", async ({
  page,
}) => {
  await resumeMatch(page);
  await expect(page.locator(".scene canvas")).toBeVisible();
  const targets = page.getByRole("group", { name: "Shot direction" });
  const shot = page.getByLabel("Shot", { exact: true });
  await targets.getByRole("button", { name: "Cover" }).click();
  await expect(shot).toHaveValue("Cover drive");
  await page.keyboard.press("l");
  await expect(shot).toHaveValue("Inside-out drive");
  await page.screenshot({
    path: "test-results/directions.png",
    fullPage: true,
  });
  await expect(page.locator(".controls .primary")).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 844 });
  await targets.getByRole("button", { name: "Square leg" }).click();
  await expect(shot).toHaveValue("Slog sweep");
  expect(
    await targets.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        el.getBoundingClientRect().right <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/directions-mobile.png" });
  await page.keyboard.press("d");
  await expect(targets).toHaveCount(0);
  await page.keyboard.press("l");
  await page.keyboard.press("7");
  await expect(shot).toHaveValue("Ramp");
  await page.keyboard.press("0");
  await expect(shot).toHaveValue("Auto");
  await page.keyboard.press("5");
  await expect(shot).toHaveValue("Inside-out drive");
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1500));
  await page.evaluate(() => {
    Math.random = () => 0.3;
  });
  await page.keyboard.press("Space");
  await page.clock.fastForward(1540);
  await page.keyboard.press("Space");
  await page.clock.fastForward(600);
  await page.clock.runFor(50);
  await page.clock.fastForward(13000);
  await page.clock.runFor(50);
  const state = await page.evaluate(
    () => JSON.parse(localStorage.getItem("ct-v2")!).state,
  );
  expect(state.history[0].contact.shot).toBe("Inside-out drive");
  expect(state.history[0].angle).toBeGreaterThan(0.5);
  expect(state.history[0].angle).toBeLessThan(1.2);
});
