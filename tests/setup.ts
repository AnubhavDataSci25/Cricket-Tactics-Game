import { expect, type Page } from "@playwright/test";

/** Resume a fresh default match, leaving reloads to exercise the real save. */
export async function resumeMatch(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem("ct-v2"))
      localStorage.setItem(
        "ct-v2",
        JSON.stringify({ version: 0, state: { started: true } }),
      );
  });
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
}

export async function startMatch(
  page: Page,
  first: "Bat" | "Bowl",
  option?: string,
) {
  if (option) {
    await page.locator(".step-tab").filter({ hasText: "Match" }).click();
    await page.getByText(option, { exact: true }).click();
  }
  await page.locator(".step-tab").filter({ hasText: "Toss" }).click();
  await page.getByRole("button", { name: "HEADS", exact: true }).click();
  await page.evaluate(() => {
    const random = Math.random;
    Math.random = () => 0.1;
    document
      .querySelector<HTMLButtonElement>(".setup-panel .launch-btn")!
      .click();
    Math.random = random;
  });
  await page
    .getByRole("button", { name: first + " First", exact: true })
    .click();
  await page.getByRole("button", { name: "Start Match", exact: true }).click();
  await expect(page.locator(".scene canvas")).toBeVisible({ timeout: 30000 });
}
