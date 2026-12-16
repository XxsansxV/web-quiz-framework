import { expect, type Locator, type Page } from "@playwright/test";

/** Opens a quiz and dismisses the intro page when present. */
export async function openQuiz(page: Page, slug = "showcase-json"): Promise<void> {
  await page.goto(`/quizzes/${slug}/index.html`);
  const start = page.getByRole("button", { name: "Start quiz" });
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

/**
 * Below 1100px the question navigator and the progress label live in a
 * sheet opened from the top bar's Questions button; above, in a sidebar.
 * Opens the sheet when the layout has one and returns the panel.
 */
export async function openQuestionPanel(page: Page): Promise<Locator> {
  // Wait for the answering layout: the toggle is rendered (hidden or not).
  const toggle = page.locator(".wqf-topbar__questions");
  await expect(toggle).toBeAttached();
  if (await toggle.isVisible()) {
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
    return page.locator(".wqf-question-sheet");
  }
  return page.locator(".wqf-sidebar");
}

/** Jumps to a question (0-based, or "last") through the navigator, in either layout. */
export async function goToQuestion(page: Page, index: number | "last"): Promise<void> {
  const panel = await openQuestionPanel(page);
  const items = panel.locator(".wqf-navigator__item");
  await (index === "last" ? items.last() : items.nth(index)).click();
}

/** Checks the "n of m answered" label, closing the sheet again on phones. */
export async function expectAnswered(page: Page, text: string): Promise<void> {
  const panel = await openQuestionPanel(page);
  await expect(panel.locator(".wqf-progress__label")).toHaveText(text);
  if (await page.locator(".wqf-topbar__questions").isVisible()) {
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
  }
}

/** Goes to the last question and finishes, confirming when the quiz asks. */
export async function finishQuiz(page: Page): Promise<void> {
  await goToQuestion(page, "last");
  await page.getByRole("button", { name: "Finish quiz" }).click();
  const confirm = page.getByRole("button", { name: "Finish anyway" });
  if (await confirm.isVisible()) {
    await confirm.click();
  }
}

/** At 640px and below the catalog filters sit behind a Filters disclosure: opens it. */
export async function showCatalogFilters(page: Page): Promise<void> {
  const toggle = page.locator('[aria-controls="wqf-filter-panel"]');
  if ((await toggle.isVisible()) && (await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.click();
  }
}

/** True when the page has no fine pointer, so touch layouts (no shortcuts hint) apply. */
export async function isTouchOnly(page: Page): Promise<boolean> {
  return page.evaluate(() => !matchMedia("(any-pointer: fine)").matches);
}
