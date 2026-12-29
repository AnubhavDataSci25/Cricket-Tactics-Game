import { expect, test } from "@playwright/test";
import { resumeMatch } from "./setup";

test("drag a full-circle aim, switch modes and play at the chosen power", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await resumeMatch(page);
  await expect(page.locator(".scene canvas")).toBeVisible();
  const stick = page.getByRole("slider", { name: "Shot joystick" });
  const power = page.getByRole("slider", { name: "Shot power" });
  const shot = page.getByLabel("Shot", { exact: true });
  const r = (await stick.boundingBox())!;
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 60, y + 80);
  await expect(stick).toHaveAttribute("aria-valuenow", "-143");
  await expect(shot).toHaveValue("Leg glance");
  await page.mouse.move(x + 30, y - 40);
  await page.mouse.up();
  await expect(stick).toHaveAttribute("aria-valuenow", "37");
  await expect(shot).toHaveValue("Cover drive");
  await page.keyboard.press("l");
  await expect(shot).toHaveValue("Inside-out drive");
  await stick.press("Shift+ArrowRight");
  await expect(stick).toHaveAttribute("aria-valuenow", "52");
  await power.press("End");
  await expect(power).toHaveValue("100");
  await page.screenshot({ path: "test-results/aim.png" });
  await page.getByRole("button", { name: "Reset aim and power" }).click();
  await expect(shot).toHaveValue("Auto");
  await expect(power).toHaveValue("75");
  await stick.press("Home");
  await stick.press("Shift+ArrowRight");
  await stick.press("Shift+ArrowRight");
  await stick.press("ArrowRight");
  await power.press("End");
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1300));
  await page.evaluate(() => {
    Math.random = () => 0.3;
  });
  await page.keyboard.press("Space");
  await expect(power).toBeDisabled();
  await expect(stick).toHaveAttribute("aria-disabled", "true");
  await page.clock.fastForward(1540);
  await page.keyboard.press("Space");
  await page.clock.fastForward(600);
  await page.clock.runFor(50);
  await page.clock.fastForward(13000);
  await page.clock.runFor(50);
  const hit = await page.evaluate(
    () => JSON.parse(localStorage.getItem("ct-v2")!).state.history[0].contact,
  );
  expect(hit.shot).toBe("Inside-out drive");
  expect(hit.target).toBeCloseTo((31 * Math.PI) / 180);
  expect(hit.power).toBe(100);
  expect(Math.abs(hit.angle - hit.target)).toBeLessThan(0.25);
  await page.clock.fastForward(3300);
  await page
    .locator(".scene")
    .screenshot({ path: "test-results/aim-impact.png" });
  await page.clock.fastForward(630);
  await page
    .locator(".scene")
    .screenshot({ path: "test-results/aim-finish.png" });
  expect(errors).toEqual([]);
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("touch aim, power and defence", async ({ page }) => {
    await resumeMatch(page);
    const stick = page.getByRole("slider", { name: "Shot joystick" });
    const power = page.getByRole("slider", { name: "Shot power" });
    await stick.tap({ position: { x: 20, y: 79 } });
    await expect(page.getByLabel("Shot", { exact: true })).toHaveValue(
      "Leg glance",
    );
    await power.tap({ position: { x: 65, y: 12 } });
    expect(Number(await power.inputValue())).toBeLessThan(40);
    await expect(page.locator(".controls .primary")).toBeInViewport({
      ratio: 1,
    });
    await page.screenshot({
      path: "test-results/aim-mobile.png",
      fullPage: true,
    });
    await page.keyboard.press("d");
    await expect(stick).toHaveCount(0);
    await expect(power).toHaveCount(0);
    await page.keyboard.press("g");
    await stick.tap();
    await expect(stick).toHaveAttribute("aria-valuetext", "Auto");
    const next = page.locator(".controls .primary");
    const before = await next.boundingBox();
    await next.tap();
    await expect(next).toContainText("Play shot");
    expect((await next.boundingBox())?.y).toBeCloseTo(before!.y);
  });
});
