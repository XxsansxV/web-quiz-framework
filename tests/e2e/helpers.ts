import { expect, type Page } from "@playwright/test";

/** Opens a quiz and dismisses the intro page when present. */
export async function openQuiz(page: Page, slug = "showcase-json"): Promise<void> {
  await page.goto(`/quizzes/${slug}/index.html`);
  const start = page.getByRole("button", { name: "Start test" });
  if (await start.isVisible()) {
    await start.click();
  }
}

/** Opens the settings menu, picks a feedback mode, and closes it with Escape. */
export async function setFeedbackMode(page: Page, mode: "Immediate" | "Deferred"): Promise<void> {
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("radio", { name: new RegExp(`^${mode}`) }).check();
  await page.keyboard.press("Escape");
  await expect(page.locator("#wqf-settings-panel")).toHaveCount(0);
}
