import { expect, test } from "@playwright/test";
import { resumeMatch } from "./setup";
import { innings } from "../src/engine";

test("speed appears at release, shot distance grows and the six is saved once", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await resumeMatch(page);
  await expect(page.locator(".scene canvas")).toBeVisible();
  await page.screenshot({
    path: "test-results/shot-broadcast.png",
    fullPage: true,
  });
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1500));
  await page.evaluate(() => {
    Math.random = () => 0.3;
  });
  await page.keyboard.press("l");
  await page.keyboard.press("Space");
  await page.clock.fastForward(400);
  const speed = page.getByTestId("ball-speed"),
    distance = page.getByTestId("shot-distance");
  await expect(speed).toContainText("—");
  await page.clock.fastForward(1140);
  await expect(speed).toHaveText(/\d+ km\/h/);
  await expect(distance).toContainText("—");
  await page.keyboard.press("Space");
  await page.clock.fastForward(600);
  await page.clock.runFor(50);
  const first = parseInt(await distance.innerText());
  expect(first).toBeGreaterThan(0);
  await page.clock.fastForward(600);
  expect(parseInt(await distance.innerText())).toBeGreaterThan(first);
  await page.screenshot({ path: "test-results/shot-live.png", fullPage: true });
  await page.clock.fastForward(13000);
  await page.clock.runFor(50);
  const state = await page.evaluate(
    () => JSON.parse(localStorage.getItem("ct-v2")!).state,
  );
  expect(state.history).toHaveLength(1);
  const read = state.history[0];
  expect(read.runs).toBe(6);
  expect(read.delivery).toMatchObject({
    total: 6,
    before: 0,
    length: state.lastBall.length,
    legal: true,
    bowler: state.s.bowler,
  });
  expect(Number.isFinite(read.delivery.x)).toBe(true);
  expect(read.carry).toBeGreaterThan(read.travel);
  await expect(distance).toHaveText(Math.round(read.carry) + " m");
  await expect(speed).toHaveText(
    Math.round(state.lastBall.speed * 3.6) + " km/h",
  );
  await page.keyboard.press("w");
  await expect(page.locator(".wheel-line")).toHaveCount(1);
  await expect(page.locator(".wheel-detail")).toContainText(
    Math.round(read.carry) + " m",
  );
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(distance).toHaveText(Math.round(read.carry) + " m");
  await page.getByTitle("Wagon wheel (W)").click();
  await expect(page.locator(".wheel-line")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("wagon wheel filters by innings, batter and runs on desktop and mobile", async ({
  page,
}) => {
  const shots = [
    [-1, 25, 1],
    [1.32, 38, 2],
    [-2.12, 41, 2],
    [0.58, 27, 1],
    [0.26, 84, 4],
    [1.16, 69, 3],
    [-0.65, 83, 6],
    [-1.34, 78, 4],
    [0.9, 81, 4],
    [2.47, 15, 0],
    [1.88, 55, 1],
    [0.08, 85, 6],
  ].map(([angle, travel, runs], i) => ({
    angle,
    travel,
    runs,
    releaseKph: 132 + i,
    striker: i % 2,
    boundary: runs >= 4,
    carry: runs === 6 ? 95 : undefined,
    contact: { miss: false, shot: "Lofted drive", label: "Sweet spot" },
  }));
  const past = innings();
  past.runs = 60;
  await page.addInitScript(
    ({ past, shots }) =>
      localStorage.setItem(
        "ct-v2",
        JSON.stringify({
          version: 0,
          state: {
            started: true,
            first: false,
            past,
            pastHistory: shots.slice(0, 3),
            history: shots,
          },
        }),
      ),
    { past, shots },
  );
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  await page.getByTitle("Wagon wheel (W)").click();
  const lines = page.locator(".wheel-line");
  await expect(lines).toHaveCount(12);
  await page.screenshot({ path: "test-results/shot-wheel.png" });
  await page.getByLabel("Wagon wheel batter").selectOption("1");
  await expect(lines).toHaveCount(6);
  await page.locator(".wheel-key").getByText("6", { exact: true }).click();
  await expect(lines).toHaveCount(1);
  await page.getByLabel("Wagon wheel innings").selectOption("0");
  await expect(lines).toHaveCount(3);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/shot-mobile.png" });
  expect(
    await page
      .locator("article")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBe(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".wheel")).toHaveCount(0);
  expect(
    await page
      .locator(".delivery-strip")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBe(0);
});
