import { test, expect, type Page } from "@playwright/test";
import { resumeMatch } from "./setup";

async function delivery(page: Page, roll: number, press: number) {
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1400));
  await page.evaluate((r) => {
    Math.random = () => r;
  }, roll);
  await page.keyboard.press("Space");
  if (press) {
    await page.clock.fastForward(press);
    await page.keyboard.press("Space");
  }
  await page.clock.fastForward(2800);
  await page.clock.runFor(50);
}
const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("ct-v2")!).state);

test("bowling plan, pitch keyboard control and responsive match layout", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "ct-v2",
      JSON.stringify({ version: 0, state: { started: true, first: false } }),
    ),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  await expect(page.locator(".scene canvas")).toBeVisible();
  for (const width of [881, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const grid = await page.locator(".layout").evaluate((el) =>
      Array.from(el.children, (c) => c.getBoundingClientRect().width),
    );
    const unit = grid.reduce((sum, w) => sum + w, 0) / 12;
    for (const [i, share] of [2, 7, 3].entries()) {
      expect(Math.abs(grid[i] - unit * share)).toBeLessThan(1);
    }
    expect(await page.locator(".bowling-panel").evaluate(
      (el) => el.scrollWidth - el.clientWidth,
    )).toBe(0);
  }
  await page.screenshot({
    path: "test-results/bowling-plan.png",
    fullPage: true,
  });
  const pad = page.getByRole("slider");
  await pad.press("ArrowUp");
  await expect(pad).toHaveAttribute("aria-valuenow", "5.25");
  await page.getByText("Round the wicket", { exact: true }).click();
  await page.screenshot({
    path: "test-results/round-wicket.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/bowling-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await delivery(page, 0.5, 1068);
  await page.clock.fastForward(18000);
  await page.clock.runFor(50);
  if (await page.getByRole("dialog").isVisible())
    await page.keyboard.press("Space");
  expect((await saved(page)).lastBall.round).toBe(true);
});
for (const [kind, roll, press] of [
  ["LBW", 0.25, 0],
  ["Edge", 0.02, 1430],
] as const) {
  test(
    kind + " decision held until review and committed once",
    async ({ page }) => {
      await resumeMatch(page);
      await expect(page.locator(".scene canvas")).toBeVisible();
      if (kind === "LBW") {
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("ArrowRight");
      }
      await delivery(page, roll, press);
      const panel = page.getByRole("dialog");
      await expect(panel).toContainText(kind);
      expect((await saved(page)).s?.balls ?? 0).toBe(0);
      await page.keyboard.press("u");
      await expect(panel.locator(".ruling")).toContainText(
        kind === "LBW" ? "Decision upheld" : "Overturned",
      );
      await page.screenshot({
        path: "test-results/drs-" + kind + ".png",
        animations: "disabled",
      });
      await page.keyboard.press("Space");
      const state = await saved(page);
      expect(state.s.balls).toBe(1);
      expect(state.s.w).toBe(kind === "LBW" ? 1 : 0);
      expect(state.reviews.user).toBe(kind === "LBW" ? 1 : 2);
      await page.getByText(/Edge check · Last ball/).click();
      await expect(page.locator(".evidence")).toContainText("No bat");
      expect((await saved(page)).s).toEqual(state.s);
    },
  );
}

test("bowling side can challenge a not-out edge appeal", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "ct-v2",
      JSON.stringify({ version: 0, state: { started: true, first: false } }),
    ),
  );
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  await expect(page.locator(".scene canvas")).toBeVisible();
  await page.getByText("Round the wicket", { exact: true }).click();
  const pad = page.getByRole("slider");
  await pad.press("ArrowUp");
  for (let i = 0; i < 4; i++) await pad.press("ArrowLeft");
  await delivery(page, 0.87, 1068);
  const panel = page.getByRole("dialog");
  await expect(panel).toContainText("NOT OUT");
  await panel.getByRole("button", { name: /Review/ }).click();
  await expect(panel).toContainText("No bat");
  await panel.getByRole("button", { name: /Continue/ }).click();
  const result = await saved(page);
  expect(result.s.w).toBe(0);
  expect(result.s.balls).toBe(1);
  expect(result.reviews).toEqual({ user: 1, cpu: 2 });
});
