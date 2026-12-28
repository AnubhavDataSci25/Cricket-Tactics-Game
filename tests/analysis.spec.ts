import { test, expect } from "@playwright/test";
import { innings, score, type Ball } from "../src/engine";

function example(values: number[]) {
  let s = innings();
  const history = values.map((n, i) => {
    const bowler = [7, 8, 9, 10, 6][Math.floor(s.balls / 6)];
    const before = s;
    const ball: Ball = n < 0 ? { runs: 0, out: "Caught" } : { runs: n };
    s = score({ ...before, bowler }, ball);
    return {
      striker: before.striker,
      angle: i * 2.6,
      travel: ball.runs >= 4 ? 75 : 30,
      runs: ball.runs,
      batRuns: ball.runs,
      releaseKph: 136 + (i % 7),
      boundary: n >= 4,
      wicket: n < 0,
      contact: { miss: false, shot: "Drive", label: "Good" },
      delivery: {
        before: before.balls,
        legal: true,
        stand: before.w,
        other: before.other,
        total: ball.runs,
        bowler,
        length:
          [1, 3, 7, 4, 5, 6, 5, 4.5, 8, 5.6, 5.2][i % 11] + 0.45 * Math.cos(i),
        x: 0.32 * Math.sin(i * 1.8),
        name: "Seamer",
      },
    };
  });
  return { s, history };
}
test("match analysis compares two innings and displays broadcast graphics", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const previous = example([
    0, 1, 1, 4, 0, 2, 4, -1, 1, 1, 0, 0, 4, 6, 1, 1, 2, 4, 0, 1, 0, -1, 6, 1, 4,
    0, 6, 0, 1, 2,
  ]);
  const current = example([
    4, 0, 0, 1, 2, 1, 0, 2, 1, -1, 1, 0, 2, 4, 1, 1, 0, 1, 6, 2, 4, 1,
  ]);
  await page.addInitScript(
    (state) =>
      localStorage.setItem("ct-v2", JSON.stringify({ version: 0, state })),
    {
      started: true,
      first: false,
      f: 5,
      ...current,
      past: previous.s,
      pastHistory: previous.history,
    },
  );
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  const tv = page.locator(".tv-graphic");
  await expect(tv).toContainText("Partnership");
  await page.mouse.move(10, 10);
  const snap = (id: string) =>
    page.screenshot({
      path: "test-results/stats-" + id + ".png",
      fullPage: true,
    });
  await expect(page.locator(".scene canvas")).toBeVisible();
  await snap("stand");
  await tv.click();
  await expect(tv).toContainText("On strike");
  await snap("batter");
  await tv.click();
  await expect(tv).toContainText("Non-striker");
  await tv.click();
  await expect(tv).toContainText("Econ");
  await page.keyboard.press("a");
  const tabs = page.locator(".analysis-tabs");
  const tab = (text: string) => tabs.getByText(text, { exact: true }).click();
  await expect(page.locator(".pitch-dot")).toHaveCount(22);
  await snap("pitch");
  await page.getByLabel("Analysis bowler").selectOption("8");
  await expect(page.locator(".pitch-dot")).toHaveCount(6);
  await page.getByLabel("Analysis innings").selectOption("0");
  await expect(page.locator(".pitch-dot")).toHaveCount(30);
  await tab("Scoring zones");
  await expect(page.locator(".zone-table h4")).toContainText(
    String(previous.s.runs),
  );
  await snap("zones");
  await page.getByLabel("Analysis batter").selectOption("0");
  await expect(page.locator(".zone-table h4")).toContainText(
    String(previous.s.bat[0].runs),
  );
  await tab("Manhattan");
  await page.mouse.move(0, 0);
  await page.getByLabel("Inspect over").selectOption("3");
  await expect(page.locator(".graph-detail")).toContainText(
    current.s.runs + "/1",
  );
  await snap("manhattan");
  await tab("Worm");
  await expect(page.locator(".score-graph polyline")).toHaveCount(2);
  await snap("worm");
  await tab("Partnerships");
  await expect(page.locator(".stand-pair")).toHaveCount(3);
  await snap("partnerships");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of [
    "Partnerships",
    "Worm",
    "Manhattan",
    "Pitch map",
    "Scoring zones",
    "Wagon wheel",
  ]) {
    await tab(name);
    expect(
      await page
        .locator("article")
        .evaluate((a) => a.scrollWidth - a.clientWidth),
    ).toBe(0);
    if (name === "Pitch map") await snap("mobile");
  }
  await page.keyboard.press("Escape");
  await snap("phone");
  await page.getByTitle("Match analysis (A)").click();
  await expect(page.locator(".pitch-dot")).toHaveCount(22);
  expect(errors).toEqual([]);
});
