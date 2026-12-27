import { expect, test } from "@playwright/test";
import { startMatch } from "./setup";

test("offline crowd, delivery calls, mute and restored sound setting", async ({
  page,
}) => {
  const events: string[] = [];
  page.on("console", (m) => {
    if (m.text().startsWith("audio:")) events.push(m.text());
  });
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const duration = this.buffer!.duration;
      const kind = this.loop
        ? "loop"
        : duration > 30
          ? "context"
          : duration > 20
            ? "call"
            : duration > 10
              ? "cheer"
              : "effect-" + Math.round((args[1] ?? 0) / 0.6);
      console.log("audio:" + kind + ":" + this.context.state);
      this.addEventListener("ended", () => console.log("audio:ended:" + kind));
      start.apply(this, args);
    };
  });
  await page.context().setOffline(true);
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  await startMatch(page, "Bat");
  await expect.poll(() => events).toContain("audio:loop:running");
  await page.evaluate(() => {
    Math.random = () => 0.58;
  });
  await page.keyboard.press("Space");
  await expect
    .poll(() => events, { timeout: 20000 })
    .toContain("audio:call:running");
  await expect.poll(() => events).toContain("audio:context:running");
  expect(events.filter((e) => e.startsWith("audio:effect"))).toEqual([
    "audio:effect-3:running",
    "audio:effect-5:running",
  ]);
  await expect(page.locator(".replayTag")).toContainText("WICKET");
  await page.getByTitle("Mute").click();
  await expect.poll(() => events).toContain("audio:ended:loop");
  await page.reload();
  await expect(page.getByTitle("Enable sound")).toBeVisible();
  expect(events.filter((e) => e.startsWith("audio:loop"))).toHaveLength(1);
  await page.getByTitle("Enable sound").click();
  await expect
    .poll(() => events.filter((e) => e === "audio:loop:running"))
    .toHaveLength(2);
});
