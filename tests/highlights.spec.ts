import { test, expect } from "@playwright/test";
import { resumeMatch } from "./setup";

for (const [name, roll, press] of [
  ["SIX", 0.3, 1550],
  ["FOUR", 0.3, 1530],
  ["WICKET", 0.3, 1620],
] as const) {
  test(
    name + " celebration, slow motion and replay without scoring again",
    async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.context().setOffline(true);
      await resumeMatch(page);
      const scene = page.locator(".scene");
      await expect(scene.locator("canvas")).toBeVisible();
      await page.clock.install();
      await page.clock.pauseAt(new Date(Date.now() + 1400));
      await page.evaluate((r) => {
        Math.random = () => r;
      }, roll);
      await page.keyboard.press("l");
      if (name === "SIX" || name === "FOUR")
        await page.getByRole("slider", { name: "Shot power" }).press("End");
      await page.keyboard.press("Space");
      await page.clock.fastForward(press);
      await page.keyboard.press("Space");
      await page.clock.fastForward(600);
      await page.clock.runFor(50);
      await page.clock.fastForward(13000);
      await page.clock.runFor(50);
      const tag = page.locator(".replayTag");
      await expect(tag).toContainText(name);
      const score = async () =>
        page.evaluate(() => JSON.parse(localStorage.getItem("ct-v2")!).state.s);
      const result = await score();
      expect(result.balls).toBe(1);
      const contact = await page.evaluate(
        () => JSON.parse(localStorage.getItem("ct-v2")!).state.history[0].contact,
      );
      expect(contact.collision).toBeTruthy();
      if (name === "SIX") expect(contact.label).toBe("Sweet spot");
      if (name === "FOUR") expect(contact.label).toBe("Off centre");
      await page.clock.fastForward(780);
      await expect(tag).toContainText("Live");
      await scene.screenshot({ path: "test-results/" + name + "-salute.png" });
      await page.clock.fastForward(2550);
      await expect(tag).toContainText("Replay");
      await scene.screenshot({ path: "test-results/" + name + "-shot.png" });
      await page.clock.fastForward(2550);
      await expect(page.locator(".replayName")).toContainText(
        name === "WICKET" ? "Caught" : "At the rope",
      );
      await scene.screenshot({ path: "test-results/" + name + "-finish.png" });
      await page.clock.fastForward(850);
      await expect(tag).toBeHidden();
      await page.getByTitle("Replay last highlight (H)").click();
      await expect(tag).toContainText("Replay");
      await page.getByTitle("Skip highlight").click();
      await expect(tag).toBeHidden();
      expect(await score()).toEqual(result);
      await page.keyboard.press("h");
      await expect(tag).toBeVisible();
      await page.keyboard.press("Space");
      await expect(tag).toBeHidden();
      await expect(page.locator(".track")).toBeVisible();
      expect(errors).toEqual([]);
    },
  );
}
