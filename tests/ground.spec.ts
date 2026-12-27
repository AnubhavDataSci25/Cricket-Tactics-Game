import { test, expect } from "@playwright/test";
import { resumeMatch } from "./setup";

test("offline 3D ground renders all three camera angles without WebGL errors", async ({
  page,
}) => {
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" ||
      /GL_INVALID|shader error|framebuffer incomplete/i.test(message.text())
    )
      failures.push(message.text().slice(0, 300));
  });
  await page.context().setOffline(true);
  await resumeMatch(page);
  const canvas = page.locator(".scene canvas");
  await expect(canvas).toBeVisible();
  await expect
    .poll(() =>
      canvas.evaluate(
        (c: HTMLCanvasElement) =>
          !!c.getContext("webgl2") && !c.getContext("webgl2")!.isContextLost(),
      ),
    )
    .toBe(true);
  const camera = page.getByTitle("Switch camera");
  const views = new Set<string>();
  for (const name of ["Broadcast", "Side", "Batter"]) {
    await expect(camera).toHaveText(name);
    const frame = await canvas.screenshot({
      path: "test-results/" + name + ".png",
    });
    expect(frame.byteLength).toBeGreaterThan(10000);
    views.add(frame.toString("base64"));
    await camera.click();
  }
  await expect(camera).toHaveText("Broadcast");
  await page.getByTitle("Switch to night match").click();
  const night = await canvas.screenshot({ path: "test-results/night.png" });
  expect(night.byteLength).toBeGreaterThan(10000);
  expect(views.has(night.toString("base64"))).toBe(false);
  await page.getByTitle("Switch to day match").click();
  expect(views.size).toBe(3);
  const portrait = page.getByTitle("Player close-up");
  await portrait.click();
  await expect(portrait).toHaveAttribute("aria-pressed", "true");
  const frame = await canvas.screenshot({ path: "test-results/player.png" });
  expect(frame.byteLength).toBeGreaterThan(10000);
  expect(views.has(frame.toString("base64"))).toBe(false);
  await page.keyboard.press("Space");
  await expect(page.locator(".track")).toBeVisible();
  await expect(portrait).toBeHidden();
  expect(failures).toEqual([]);
});
