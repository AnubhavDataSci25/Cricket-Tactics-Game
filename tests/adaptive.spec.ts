import { expect, test } from "@playwright/test";
import { innings, score } from "../src/engine";
import { resumeMatch, startMatch } from "./setup";

test("records only settled swings, keeps memory on reload and clears without losing form", async ({
  page,
}) => {
  await resumeMatch(page);
  const ui = page.getByTitle("Match dynamics");
  await expect(ui).toBeVisible();
  await expect(ui).toContainText("Confidence50");
  const state = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("ct-v2")!).state);
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1500));
  await page.evaluate(() => {
    Math.random = () => 0.3;
  });
  await page.keyboard.press("l");
  await page.getByRole("slider", { name: "Shot power" }).press("End");
  await page.keyboard.press("Space");
  // Find the sweet spot for the six and its two-point confidence bonus.
  await page.clock.fastForward(1550);
  await page.keyboard.press("Space");
  await page.clock.fastForward(600);
  await page.clock.runFor(50);
  expect((await state()).memory?.batting ?? []).toHaveLength(0);
  await page.clock.fastForward(13000);
  await page.clock.runFor(50);
  expect((await state()).memory.batting).toHaveLength(1);
  await page.reload();
  await ui.click();
  await expect(page.locator(".form-report")).toContainText("1 recent");
  await page.getByText("Clear learned patterns").click();
  const after = await state();
  expect(after.memory).toEqual({ batting: [], bowling: [] });
  expect(after.s.runs).toBe(6);
  expect(after.history).toHaveLength(1);
  expect(after.history[0].contact.label).toBe("Sweet spot");
  await page.keyboard.press("Escape");
  await expect(ui).toContainText("Confidence63");
});

test("new Pro match keeps batting habits from Expert and starts fresh player form", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "ct-v2",
      JSON.stringify({
        version: 0,
        state: {
          started: true,
          level: 2,
          first: false,
          memory: {
            batting: Array(6).fill({ side: 1, loft: false, timing: 0 }),
            bowling: [],
          },
        },
      }),
    );
  });
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  await page.getByText("New match", { exact: true }).click();
  await startMatch(page, "Bat", "Pro");
  const ui = page.getByTitle("Match dynamics");
  await expect(ui).toContainText("Off-side preference");
  await expect(ui).toContainText("Confidence50");
  await expect(ui).toContainText("Rhythm50");
  await ui.click();
  await expect(page.locator(".form-report")).toContainText("Pro AI");
});

test("late-chase pressure, pattern prediction and Club isolation", async ({
  page,
}) => {
  let s = innings();
  const history = [1, 0, 2, 0, 1, 1, 0, 4, 1, 1].map((runs, i) => {
    const before = s;
    s = score({ ...s, bowler: i < 6 ? 7 : 8 }, { runs });
    return {
      runs,
      striker: before.striker,
      variation: 0,
      angle: 0,
      mode: 0,
      line: 0,
      stop: -1,
      wicket: false,
      boundary: runs === 4,
      delivery: {
        legal: true,
        length: i % 2 ? 8 : 1,
        x: 0,
        name: "Seam",
        total: runs,
        bowler: s.bowler,
        other: before.other,
        before: before.balls,
        stand: 0,
        accuracy: 0.92,
      },
    };
  });
  const state = {
    started: true,
    first: true,
    level: 2,
    s,
    history,
    past: { ...innings(), balls: 12, runs: s.runs + 3 },
    memory: {
      bowling: history.map((r, i) => ({
        zone: i % 2 ? "Short" : "Yorker",
        line: 0,
        start: i % 6 === 0,
      })),
      batting: [],
    },
  };
  await page.addInitScript((data) => {
    if (!localStorage.getItem("ct-v2"))
      localStorage.setItem(
        "ct-v2",
        JSON.stringify({ version: 0, state: data }),
      );
  }, state);
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  const ui = page.getByTitle("Match dynamics");
  await expect(ui).toContainText("Yorker after short");
  await page.screenshot({
    path: "test-results/dynamics-match.png",
    fullPage: true,
  });
  await ui.click();
  await expect(page.locator(".form-report")).toContainText("Expert AI");
  await page.screenshot({ path: "test-results/dynamics-report.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/dynamics-mobile.png" });
  expect(
    await page
      .locator("article")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBe(0);
  await page.keyboard.press("Escape");
  expect(await ui.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByText("New match", { exact: true }).click();
  await startMatch(page, "Bowl", "Club");
  await expect(page.locator(".intel")).toContainText("Club AI");
  await expect(ui).toHaveCount(0);
});
