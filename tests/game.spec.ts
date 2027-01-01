import { test, expect } from "@playwright/test";
import { resumeMatch, startMatch } from "./setup";
test("play through a short match", async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await resumeMatch(page);
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "test-results/screen.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  await page.getByText("New match", { exact: true }).click();
  await startMatch(page, "Bowl");
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1500));
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 32; i++) {
      const btn = page.locator(".primary");
      if ((await btn.textContent())?.match(/Start chase|New match/)) break;
      await page.keyboard.press("Space");
      await page.clock.fastForward(j === 0 ? 1068 : 1356);
      await page.keyboard.press("Space");
      await page.clock.fastForward(1580);
      await page.clock.runFor(48);
      await page.clock.fastForward(20000);
      await page.clock.runFor(50);
      if (await page.getByRole("dialog", { name: /Decision review|Third umpire/ }).isVisible())
        await page.keyboard.press("Space");
    }
    if (!j) {
      await expect(page.locator(".primary")).toContainText("Start chase");
      await page.keyboard.press("Space");
    }
  }
  await expect(page.locator(".primary")).toContainText("New match");
  await page.reload();
  await expect(page.locator(".primary")).toContainText("New match");
});
test("field editor and persistence", async ({ page }) => {
  await resumeMatch(page);
  await page.getByText("View field").click();
  await page.getByText("Back to batting").click();
  await page.getByText("New match", { exact: true }).click();
  await startMatch(page, "Bowl", "Expert");
  await page.getByText("Set field", { exact: true }).click();
  const f = page.locator('[data-player="2"]');
  const p = await f.boundingBox();
  if (!p) throw Error("missing fielder");
  await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
  await page.mouse.down();
  await page.mouse.move(p.x + p.width / 2 + 36, p.y + p.height / 2 - 5, {
    steps: 6,
  });
  await page.mouse.up();
  await expect(page.locator(".valid")).toContainText("Custom");
  const actual = await f.getAttribute("transform");
  await page.getByLabel("Formation name").fill("Straight cover");
  await page.getByTitle("Save formation").click();
  await page.screenshot({ path: "test-results/field.png" });
  await page.getByText("Apply field").click();
  await page.reload();
  await expect(page.locator(".intel")).toContainText("Straight cover");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Set field", { exact: true }).click();
  await page.getByText("Spin attack", { exact: true }).click();
  await page.getByLabel("Saved formations").selectOption("0");
  await expect(f).toHaveAttribute("transform", actual!);
  await page.screenshot({ path: "test-results/fieldmobile.png" });
  await page.locator('[data-player="3"]').focus();
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".valid")).toContainText("Custom");
});
test("manual run calls and live chase", async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await resumeMatch(page);
  await page.locator("canvas").waitFor();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1200));
  await page.evaluate(() => {
    Math.random = () => 0.58;
  });
  await page.keyboard.press("Space");
  await page.clock.runFor(1544);
  await page.keyboard.press("Space");
  await page.clock.runFor(400);
  await expect(page.locator(".runbar")).toBeVisible();
  await page.keyboard.press("r");
  await page.clock.runFor(420);
  await page.locator(".runbar .primary").click();
  await page.clock.runFor(60);
  await expect(page.locator(".runbar")).toContainText("Next queued");
  await page.keyboard.press("s");
  await page.clock.runFor(80);
  await expect(page.locator(".runbar")).not.toContainText("Next queued");
  await page.screenshot({ path: "test-results/chase.png", fullPage: true });
  await page.clock.fastForward(20000);
  await page.clock.runFor(80);
  await expect(page.locator(".numbers")).toContainText("0.1");
});
for (const type of ["dive", "relay"]) {
  test(type + " animation and saved energy", async ({ page }) => {
    page.on("pageerror", (e) => {
      throw e;
    });
    await resumeMatch(page);
    await page.locator("canvas").waitFor();
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1200));
    const relay = type === "relay";
    if (relay) await page.keyboard.press("l");
    await page.evaluate(
      (v) => {
        Math.random = () => v;
      },
      0.46,
    );

    await page.keyboard.press("Space");
    // A late drive reaches Marsh on the dive. A loft into the deep forces a relay.
    await page.clock.fastForward(1590);
    await page.keyboard.press("Space");
    await page.clock.fastForward(450);
    await page.clock.runFor(50);
    await page.clock.fastForward(relay ? 5450 : 1200);
    await page.clock.runFor(55);
    await page.screenshot({
      path: "test-results/" + type + ".png",
      fullPage: true,
    });
    await expect(page.locator(".runbar")).toContainText(
      relay ? "Relay throw" : "Diving stop",
    );
    await page.clock.fastForward(18000);
    await page.clock.runFor(60);
    const energy = page.locator(".energy").last();
    const after = await energy.textContent();
    expect(after).not.toBe("100%");
    await page.keyboard.press("h");
    await page.clock.runFor(65);
    await expect(page.locator(".replayTag")).toContainText("FIELDING");
    await page.clock.fastForward(1600);
    await page.clock.runFor(32);
    await expect(page.locator(".replayName")).toContainText(
      relay ? "Relay throw" : "Dive & return",
    );
    await page.clock.fastForward(12000);
    await page.clock.runFor(65);
    await expect(page.locator(".replayTag")).toBeHidden();
    await expect(page.locator(".numbers")).toContainText("0.1");
    await page.reload();
    await expect(energy).toHaveText(after!);
    await expect(page.locator(".intel")).toContainText(
      relay ? "relay" : "Diving stop",
    );
  });
}
test("pitch selection, swing and trajectory report", async ({ page }) => {
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  await startMatch(page, "Bowl", "Green");
  await page
    .getByLabel("Delivery", { exact: true })
    .selectOption({ label: "Outswing" });
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1200));
  await page.keyboard.press("Space");
  await page.clock.runFor(1068);
  await page.keyboard.press("Space");
  await page.clock.runFor(814);
  await page.screenshot({ path: "test-results/swing.png", fullPage: true });
  await page.clock.runFor(950);
  await page.clock.fastForward(20000);
  await page.clock.runFor(100);
  await page.reload();
  await page.getByTitle("Pitch report").click();
  await expect(page.locator(".pitchReport")).toContainText("Green pitch");
  await expect(page.locator(".pitchReport")).toContainText("Outswing");
  await expect(page.locator(".flightReadout")).toContainText("Conventional swing");
  await expect(page.locator(".flightReadout")).toContainText(/\d+ → \d+ rpm/);
  await expect(page.locator(".flightReadout")).toContainText("Ball wear 0%");
  await page.screenshot({ path: "test-results/report.png", fullPage: true });
});
test("manual shot, touch footwork and wear persist in the report", async ({
  page,
}) => {
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  await page.setViewportSize({ width: 390, height: 844 });
  await startMatch(page, "Bat", "Dry");
  await page
    .getByLabel("Shot", { exact: true })
    .selectOption({ label: "Reverse sweep" });
  await page.getByText("Front", { exact: true }).click();
  await page.getByLabel("Step right").click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1200));
  await page.evaluate(() => {
    Math.random = () => 0.59;
  });
  await page.keyboard.press("Space");
  await page.clock.runFor(1558);
  await page.keyboard.press("Space");
  await page.clock.runFor(200);
  await page.screenshot({ path: "test-results/footwork.png", fullPage: true });
  await page.clock.runFor(550);
  await page.clock.fastForward(20000);
  await page.clock.runFor(80);
  await page.reload();
  await page.getByTitle("Pitch report").click();
  await expect(page.locator(".lastShot")).toContainText("Reverse sweep");
  await expect(page.locator(".lastShot")).toContainText("Front foot");
  await expect(page.locator(".endNow")).toContainText(/[1-9][0-9]*%/);
  await page.screenshot({ path: "test-results/contact.png", fullPage: true });
});
