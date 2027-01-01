import { test, expect } from "@playwright/test";
import { resumeMatch } from "./setup";

for (const kind of ["Stumping", "Run out", "LBW"]) {
  test(
    kind + " replay reconstructs the delivery and scores once",
    async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text().slice(0, 150));
      });
      await resumeMatch(page);
      await expect(page.locator(".scene canvas")).toBeVisible();
      if (kind === "Stumping")
        await page.getByRole("button", { name: "Charge" }).click();
      if (kind === "LBW") {
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("ArrowRight");
      }
      await page.clock.install();
      await page.clock.pauseAt(new Date(Date.now() + 1500));
      await page.evaluate(
        (n) => {
          Math.random = () => n;
        },
        kind === "Stumping" ? 0.02 : kind === "LBW" ? 0.25 : 0.82,
      );
      await page.keyboard.press("Space");
      if (kind === "Run out") {
        await page.clock.fastForward(1627);
        await page.keyboard.press("Space");
        await page.clock.fastForward(650);
        await page.clock.runFor(32);
        // A hesitant call leaves the runner short on the return from cover.
        await page.clock.fastForward(520);
        await page.keyboard.press("r");
        await page.clock.fastForward(12000);
      } else await page.clock.fastForward(3000);
      await page.clock.runFor(64);
      const panel = page.getByRole("dialog");
      await expect(panel).toBeVisible();
      if (kind === "LBW") await page.keyboard.press("u");
      await expect(panel).toContainText(kind);
      await expect(panel.locator("canvas")).toBeVisible();
      const score = () =>
        page.evaluate(() => JSON.parse(localStorage.getItem("ct-v2")!).state);
      expect((await score()).s?.balls ?? 0).toBe(0);
      const slider = panel.getByRole("slider");
      await page.clock.runFor(100);
      expect(Number(await slider.inputValue())).toBeGreaterThan(0);
      const seek = async (time: number) => {
        await slider.evaluate((el, time) => {
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value",
          )!.set!.call(el, String(time));
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }, time);
        await page.clock.runFor(32);
      };
      if (kind === "LBW") {
        await seek(2030);
        await page.screenshot({ path: "test-results/third-tracking.png" });
      }
      await seek(kind === "LBW" ? 4450 : 3450);
      await page.screenshot({ path: "test-results/signal-" + kind + ".png" });
      await panel
        .getByText(kind === "LBW" ? "At wickets" : "Bail frame", {
          exact: true,
        })
        .click();
      await page.clock.runFor(50);
      const canvas = panel.locator("canvas");
      const frame = await canvas.screenshot();
      await page.screenshot({ path: "test-results/third-" + kind + ".png" });
      await panel.getByLabel("Switch review camera").click();
      await page.clock.runFor(50);
      expect((await canvas.screenshot()).equals(frame)).toBe(false);
      await panel.getByLabel("Previous frame").click();
      await panel.getByLabel("Next frame").click();
      await panel.getByText("UltraEdge", { exact: true }).click();
      await panel.getByText("At bat", { exact: true }).click();
      await page.clock.runFor(50);
      await expect(panel.locator(".trace")).toBeVisible();
      await page.screenshot({ path: "test-results/ultra-" + kind + ".png" });
      await page.keyboard.press("Space");
      const result = await score();
      expect(result.s.w).toBe(1);
      expect(result.s.balls).toBe(1);
      expect(result.reviews.user).toBe(kind === "LBW" ? 1 : 2);
      await page.getByText(/Edge check · Last ball/).click();
      await expect(page.locator(".evidence canvas")).toBeVisible();
      expect((await score()).s).toEqual(result.s);
      expect(errors).toEqual([]);
    },
  );
}

test("UltraEdge moves the contact spike across the time cursor on a real edge", async ({
  page,
}) => {
  await resumeMatch(page);
  await expect(page.locator(".scene canvas")).toBeVisible();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1400));
  await page.evaluate(() => {
    Math.random = () => 0.3;
  });
  await page.keyboard.press("l");
  await page.keyboard.press("Space");
  // This seeded delivery arrives at 1545 ms. A loft 45 ms early
  // clips the inside edge under the current swing and flight model.
  await page.clock.fastForward(1500);
  await page.keyboard.press("Space");
  await page.clock.fastForward(600);
  await page.clock.runFor(50);
  await page.clock.fastForward(14000);
  await page.clock.runFor(50);
  if (await page.getByRole("dialog").isVisible())
    await page.keyboard.press("Space");
  await page.getByText(/Edge check · Last ball/).click();
  await expect(page.locator(".checks")).toContainText("Inside edge");
  await page.getByText("At bat", { exact: true }).click();
  await page.clock.runFor(32);
  const trace = page.locator(".trace polyline");
  const atBat = await trace.getAttribute("points");
  await page.screenshot({ path: "test-results/third-edge.png" });
  await page.getByLabel("Next frame").click();
  expect(await trace.getAttribute("points")).not.toEqual(atBat);
});
