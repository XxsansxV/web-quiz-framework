import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const QUIZ = "/quizzes/web-basics-check/index.html";

/** Simulates switching away from the window (a tab or app switch blurs it). */
async function leave(page: Page): Promise<void> {
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
}

async function expectNoViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
}

test("the integrity-mode example warns, then submits on the third leave", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.resolve() },
    });
  });
  await page.goto(QUIZ);
  const notice = page.getByRole("region", { name: "Integrity mode" });
  await expect(notice).toContainText("After you leave 3 times");
  await expect(notice).toContainText("Copying question text is blocked");
  await expect(page.getByRole("button", { name: "Study with flashcards" })).toHaveCount(0);
  await expectNoViolations(page);

  await page.getByRole("button", { name: "Start quiz" }).click();
  await page.getByRole("radio", { name: "Markup", exact: true }).check();
  await page.getByRole("button", { name: "Copy code" }).click();
  // The button's text and accessible name both say why nothing was copied.
  await expect(page.getByRole("button", { name: "Copying is off" })).toHaveText("Copying is off");

  await leave(page);
  const warning = page.getByRole("dialog", { name: "You left the quiz" });
  await expect(warning).toContainText("If you leave 2 more times");
  await expectNoViolations(page);
  await warning.getByRole("button", { name: "Return to full screen" }).click();
  await expect(warning).toHaveCount(0);

  // A tab switch fires blur and visibilitychange together; one leave per second counts.
  await page.waitForTimeout(1100);
  await leave(page);
  await expect(warning).toContainText("If you leave 1 more time");
  await warning.getByRole("button", { name: "Return to full screen" }).click();

  await page.waitForTimeout(1100);
  await leave(page);
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
  const log = page.getByRole("region", { name: "Integrity log" });
  await expect(log).toContainText("Left the quiz: 3");
  await expect(log.locator("li")).toHaveCount(7); // 3 counts + 4 events
  // The answer given before the submission was graded.
  await expect(page.locator(".wqf-review-card").first()).toContainText("Markup");
});
