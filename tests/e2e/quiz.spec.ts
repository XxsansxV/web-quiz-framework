import { expect, test, type Page } from "@playwright/test";

async function checkCurrent(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Check answer", exact: true }).click();
  await expect(page.locator(".wqf-feedback")).toBeVisible();
}

async function next(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Next" }).click();
}

test("completes a 7-type quiz in immediate mode", async ({ page }) => {
  await page.goto("/quizzes/showcase-json/index.html");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Showcase Quiz (JSON)");

  // q1: single-choice
  await page.locator("#wqf-q1-b").check();
  await checkCurrent(page);
  await expect(page.locator(".wqf-feedback")).toContainText("Correct");
  await next(page);

  // q2: multi-select
  await page.locator("#wqf-q2-a").check();
  await page.locator("#wqf-q2-c").check();
  await page.locator("#wqf-q2-d").check();
  await checkCurrent(page);
  await next(page);

  // q3: true-false
  await page.locator("#wqf-q3-false").check();
  await checkCurrent(page);
  await next(page);

  // q4: short-answer
  await page.locator("#wqf-q4-input").fill("Content-Type");
  await checkCurrent(page);
  await next(page);

  // q5: long-answer self-assessment
  await page
    .locator("#wqf-q5-response")
    .fill("Build-time compilation keeps the browser bundle small and sanitizes once.");
  await page.getByRole("button", { name: "Reveal sample answer & rubric" }).click();
  await page.locator("#wqf-q5-rubric-r1").check();
  await page.locator("#wqf-q5-rubric-r2").check();
  await page.getByRole("button", { name: "Confirm self-assessment" }).click();
  await expect(page.locator(".wqf-feedback")).toContainText("Correct");
  await next(page);

  // q6: ordering via the move controls
  await page.locator(".wqf-ordering__button").nth(1).click();
  await checkCurrent(page);
  await next(page);

  // q7: matching
  const selects = page.locator(".wqf-select");
  await selects.nth(0).selectOption({ label: "Checks schema compliance" });
  await selects.nth(1).selectOption({ label: "Translates between .md and .json" });
  await selects.nth(2).selectOption({ label: "Generates static HTML and assets" });
  await checkCurrent(page);

  await page.getByRole("button", { name: "Finish & view results" }).click();
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
  await expect(page.locator(".wqf-results__score")).toContainText("/");
  await page.getByRole("link", { name: "Back to all quizzes" }).click();
  await expect(page.locator(".wqf-quiz-card").first()).toContainText("Best");
});

test("switches modes mid-quiz without losing answers, then submits deferred", async ({ page }) => {
  await page.goto("/quizzes/showcase-json/index.html");
  await page.getByRole("button", { name: "Deferred" }).click();
  await page.locator("#wqf-q1-b").check();

  await page.getByRole("button", { name: "Immediate" }).click();
  await expect(page.locator("#wqf-q1-b")).toBeChecked();
  await expect(page.getByRole("button", { name: "Check answer", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Deferred" }).click();
  await expect(page.getByRole("button", { name: "Check answer", exact: true })).toHaveCount(0);
  await expect(page.locator(".wqf-feedback")).toHaveCount(0);

  await page.getByRole("button", { name: "Submit quiz" }).click();
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
});

test("runs long-answer self-assessment from the deferred review stage", async ({ page }) => {
  await page.goto("/quizzes/showcase-json/index.html");
  await page.getByRole("button", { name: "Deferred" }).click();
  const navigator = page.getByRole("navigation", { name: "Question navigator" });
  await navigator.getByRole("button").nth(4).click();

  await page
    .locator("#wqf-q5-response")
    .fill("Compiling at build time removes runtime parsers and sanitizes HTML once.");
  await page.getByRole("button", { name: "Submit quiz" }).click();

  await expect(page.getByRole("heading", { name: "Self-assessment review" })).toBeVisible();
  await page.locator("#wqf-q5-rubric-r1").check();
  await page.locator("#wqf-q5-rubric-r2").check();
  await page.getByRole("button", { name: "Finalize score" }).click();
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
});

test("operates choice, hint, and ordering controls with the keyboard", async ({ page }) => {
  await page.goto("/quizzes/showcase-json/index.html");

  await page.locator("#wqf-q1-a").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#wqf-q1-b")).toBeChecked();

  const navigator = page.getByRole("navigation", { name: "Question navigator" });
  await navigator.getByRole("button").nth(2).click();
  const hint = page.getByRole("button", { name: "Show hint" });
  await hint.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Hide hint" })).toBeVisible();

  await navigator.getByRole("button").nth(5).click();
  const moveDown = page.locator(".wqf-ordering__button").nth(1);
  await moveDown.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('[aria-live="polite"]')).toContainText("Moved");
});
