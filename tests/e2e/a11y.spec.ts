import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { finishQuiz, openQuiz } from "./helpers";

/** Fails on any WCAG 2.1 A/AA violation axe finds on the current page state. */
async function expectNoViolations(page: Page, screen: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const summary = results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact ?? "?"}): ${violation.help}\n    ${violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(" "))
        .join("\n    ")}`,
  );
  expect(summary, `${screen} has accessibility violations`).toEqual([]);
}

test("the quiz progress track clears the Settings focus ring on desktop and mobile", async ({
  page,
}) => {
  await openQuiz(page);
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await settings.focus();
    const ringBottom = await settings.evaluate((button) => {
      const style = getComputedStyle(button);
      return (
        button.getBoundingClientRect().bottom +
        parseFloat(style.outlineWidth) +
        parseFloat(style.outlineOffset)
      );
    });
    const track = await page.locator(".wqf-topbar__progress").boundingBox();
    expect(track?.y).toBeGreaterThan(ringBottom);
  }
});

test("the mobile question navigator restores keyboard focus when dismissed", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openQuiz(page);
  const opener = page.getByRole("button", { name: /^Questions \d+ \/ \d+$/ });
  await opener.focus();
  await page.keyboard.press("Enter");
  const sheet = page.getByRole("dialog", { name: "Questions" });
  await expect(sheet.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await expectNoViolations(page, "mobile question navigator");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("mobile Settings sits flush at the bottom and stacks backup actions", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openQuiz(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings).toHaveCSS("border-bottom-left-radius", "0px");
  await expect(settings).toHaveCSS("border-bottom-right-radius", "0px");
  const backup = settings.getByRole("button", { name: "Back up progress" });
  const restore = settings.getByRole("button", { name: "Restore from backup" });
  // The sheet slides in; measure once it has settled, or the buttons are
  // caught mid-transition at positions that can overlap.
  await settings.evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
  const backupBounds = await backup.boundingBox();
  const restoreBounds = await restore.boundingBox();
  expect(restoreBounds?.y).toBeGreaterThan((backupBounds?.y ?? 0) + (backupBounds?.height ?? 0));
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`accessibility scan (${colorScheme})`, () => {
    test.use({ colorScheme });

    test("catalog, filters, and settings", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator(".wqf-quiz-card").first()).toBeVisible();
      await expectNoViolations(page, "catalog");
      await page.getByRole("button", { name: "Settings" }).click();
      await expectNoViolations(page, "settings dialog");
    });

    test("quiz intro, questions, and results", async ({ page }) => {
      await page.goto("/quizzes/showcase-json/index.html");
      await expectNoViolations(page, "quiz intro");
      await openQuiz(page);
      await expectNoViolations(page, "question");
      await page.locator("#wqf-q1-b").check();
      await page.getByRole("button", { name: "Check answer", exact: true }).click();
      await expectNoViolations(page, "question feedback");
      await finishQuiz(page);
      await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
      await expectNoViolations(page, "results");
    });

    test("flashcards", async ({ page }) => {
      await page.goto("/quizzes/showcase-json/index.html");
      await page.getByRole("button", { name: "Study with flashcards" }).click();
      await expectNoViolations(page, "flashcard front");
      await page.getByRole("button", { name: "Show answer" }).click();
      await expect(page.getByRole("heading", { name: "Correct answer" })).toBeFocused();
      await expectNoViolations(page, "flashcard back");
      await page.keyboard.press("3");
      await expect(page.locator("#wqf-flashcard-title")).toBeFocused();
      await expect(page.getByRole("button", { name: "Show answer" })).toBeVisible();
    });
  });
}
