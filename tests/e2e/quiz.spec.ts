import { expect, test, type Page } from "@playwright/test";
import { finishQuiz, openQuiz, setFeedbackMode } from "./helpers";

async function checkCurrent(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Check answer", exact: true }).click();
  await expect(page.locator(".wqf-feedback")).toBeVisible();
}

async function next(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Next question" }).click();
}

test("completes the showcase quiz in immediate mode", async ({ page }) => {
  await openQuiz(page);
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

  // q7: matching cards
  const leftCards = page.locator(".wqf-matching__card--left");
  const rightCards = page.locator(".wqf-matching__card--right");
  await leftCards.nth(0).click();
  await rightCards.filter({ hasText: "Checks schema compliance" }).click();
  await leftCards.nth(1).click();
  await rightCards.filter({ hasText: "Translates between .md and .json" }).click();
  await leftCards.nth(2).click();
  await rightCards.filter({ hasText: "Generates static HTML and assets" }).click();
  await checkCurrent(page);

  await finishQuiz(page);
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
  await expect(page.locator(".wqf-results__score")).toContainText("/");

  await page.getByRole("link", { name: "Exit quiz" }).click();
  await expect(page.locator(".wqf-quiz-card").first()).toContainText("Best");
});

test("clearing the last selection updates progress and disables checking", async ({ page }) => {
  await openQuiz(page);
  await page.getByRole("button", { name: "Next question" }).click();
  const option = page.getByRole("checkbox", { name: "array", exact: true });
  const row = page.locator(".wqf-option").filter({ has: option });
  const radius = await row.evaluate((element) => getComputedStyle(element).borderRadius);
  await option.check();
  await expect(row).toHaveCSS("border-radius", "20px");
  const progress = page.locator(".wqf-sidebar .wqf-progress__label");
  await expect(progress).toHaveText("1 of 9 answered");
  await option.uncheck();
  await expect(row).toHaveCSS("border-radius", radius);
  await expect(progress).toHaveText("0 of 9 answered");
  await expect(page.getByRole("button", { name: "Check answer", exact: true })).toBeDisabled();
  await page.reload();
  await page.getByRole("button", { name: "Resume quiz", exact: true }).click();
  await expect(progress).toHaveText("0 of 9 answered");
});

test("clicking anywhere on an option card selects it", async ({ page }) => {
  await openQuiz(page);
  const option = page.locator(".wqf-option").filter({ hasText: "201 Created" });
  const box = await option.boundingBox();
  expect(box).not.toBeNull();
  if (box !== null) {
    // Top-left corner is padding, not the input or text: the old dead zone.
    await option.click({ position: { x: 5, y: 5 } });
  }
  await expect(page.locator("#wqf-q1-b")).toBeChecked();
});

test("switches modes mid-quiz without losing answers, then submits deferred", async ({ page }) => {
  await openQuiz(page);
  await setFeedbackMode(page, "Deferred");
  await page.locator("#wqf-q1-b").check();

  await setFeedbackMode(page, "Immediate");
  await expect(page.locator("#wqf-q1-b")).toBeChecked();
  await expect(page.getByRole("button", { name: "Check answer", exact: true })).toBeVisible();

  await setFeedbackMode(page, "Deferred");
  await expect(page.getByRole("button", { name: "Check answer", exact: true })).toHaveCount(0);
  await expect(page.locator(".wqf-feedback")).toHaveCount(0);

  await finishQuiz(page);
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
});

test("changes appearance from the settings menu", async ({ page }) => {
  await openQuiz(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("radio", { name: "Dark", exact: true }).check();
  await expect(page.locator("html")).toHaveAttribute("data-wqf-color-scheme", "dark");
});

test("runs long-answer self-assessment from the deferred review stage", async ({ page }) => {
  await openQuiz(page);
  await setFeedbackMode(page, "Deferred");
  const navigator = page.getByRole("navigation", { name: "Question navigator" });
  await navigator.getByRole("button").nth(4).click();

  await page
    .locator("#wqf-q5-response")
    .fill("Compiling at build time removes runtime parsers and sanitizes HTML once.");
  // Deferred mode keeps the sample answer hidden until the self-review step.
  await expect(page.getByRole("button", { name: "Reveal sample answer & rubric" })).toHaveCount(0);
  await finishQuiz(page);

  await expect(page.getByRole("heading", { name: "Self-assessment review" })).toBeVisible();
  await page.locator("#wqf-q5-rubric-r1").check();
  await page.locator("#wqf-q5-rubric-r2").check();
  await page.getByRole("button", { name: "Finalize score" }).click();
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
});

test("reorders ordering items by dragging", async ({ page }) => {
  await openQuiz(page);
  const navigator = page.getByRole("navigation", { name: "Question navigator" });
  await navigator.getByRole("button").nth(5).click();

  const items = page.locator(".wqf-ordering__item");
  const firstText = await items.nth(0).locator(".wqf-ordering__text").textContent();
  const handleBox = await items.nth(0).locator(".wqf-ordering__handle").boundingBox();
  const targetBox = await items.nth(2).boundingBox();
  expect(handleBox).not.toBeNull();
  expect(targetBox).not.toBeNull();
  if (handleBox === null || targetBox === null) {
    return;
  }

  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, {
    steps: 8,
  });
  await page.mouse.up();

  await expect(items.nth(2).locator(".wqf-ordering__text")).toHaveText(firstText ?? "");
});

test("uses one select per item for matching on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openQuiz(page);
  // The navigator lives in a panel opened from the top bar on narrow screens.
  await page.getByRole("button", { name: /^Questions \d+ \/ \d+$/ }).click();
  const navigator = page.getByRole("navigation", { name: "Question navigator" });
  await navigator.getByRole("button").nth(6).click();
  await expect(navigator).toBeHidden();
  const selects = page.locator(".wqf-matching--select select");
  await expect(selects).toHaveCount(3);
  await selects.nth(0).selectOption({ label: "Checks schema compliance" });
  await expect(page.getByRole("button", { name: "Check answer", exact: true })).toBeEnabled();
});

test("shares a result link that opens a read-only result", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://127.0.0.1:4173",
  });
  await openQuiz(page);
  await page.locator("#wqf-q1-b").check();
  await finishQuiz(page);
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();

  await page.getByRole("button", { name: "Copy share link" }).click();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toContain("#wqf-result=");

  await page.goto("about:blank");
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Shared result" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Take this quiz" })).toBeVisible();
});

test("operates choice, hint, and ordering controls with the keyboard", async ({ page }) => {
  await openQuiz(page);

  await page.locator("#wqf-q1-a").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#wqf-q1-b")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#wqf-q1-b")).toBeChecked();
  await page.getByRole("button", { name: "Check answer", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".wqf-feedback")).toBeVisible();

  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("heading", { name: /Question 2/ })).toBeVisible();
  await page.keyboard.press("Shift+Enter");
  await expect(page.getByRole("heading", { name: /Question 1/ })).toBeVisible();

  const navigator = page.getByRole("navigation", { name: "Question navigator" });
  await navigator.getByRole("button").nth(2).click();
  const hint = page.getByRole("button", { name: "Show hint" });
  await hint.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Hide hint" })).toBeVisible();

  await navigator.getByRole("button").nth(5).click();
  const firstItem = page.locator(".wqf-ordering__item").first();
  await firstItem.focus();
  const firstText = await firstItem.locator(".wqf-ordering__text").textContent();
  await page.keyboard.press("Alt+ArrowDown");
  await expect(
    page.locator(".wqf-ordering__item").nth(1).locator(".wqf-ordering__text"),
  ).toHaveText(firstText ?? "");
  await expect(page.locator('[aria-live="polite"]')).toContainText("Moved");
});

test("fills cloze blanks rendered inside the prompt text", async ({ page }) => {
  await openQuiz(page);
  await page.locator(".wqf-navigator__item").filter({ hasText: /^9/ }).click();

  const inputs = page.locator(".wqf-cloze__text p .wqf-cloze__input");
  await expect(inputs).toHaveCount(2);
  await page.getByRole("textbox", { name: "Blank 1: port" }).fill("443");
  await page.getByRole("textbox", { name: "Blank 2: scheme" }).fill("https");

  // Answers survive leaving the question and coming back.
  await page.locator(".wqf-navigator__item").filter({ hasText: /^1/ }).first().click();
  await page.locator(".wqf-navigator__item").filter({ hasText: /^9/ }).click();
  await expect(page.getByRole("textbox", { name: "Blank 1: port" })).toHaveValue("443");

  await checkCurrent(page);
  await expect(page.locator(".wqf-feedback")).toContainText("Correct");
  await expect(page.getByRole("textbox", { name: "Blank 2: scheme" })).toBeDisabled();
});

test("asks before finishing with unanswered questions and keeps the attempt open", async ({
  page,
}) => {
  await openQuiz(page);
  await page.locator(".wqf-navigator__item").last().click();
  // On the last question, Next becomes Finish.
  await expect(page.getByRole("button", { name: "Next question" })).toHaveCount(0);
  await page.getByRole("button", { name: "Finish quiz" }).click();
  const dialog = page.getByRole("dialog", { name: "Finish the quiz?" });
  await expect(dialog).toContainText("9 questions are unanswered");

  // Jumping to an unanswered question closes the dialog.
  await dialog.getByRole("button", { name: "Question 3" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Question 3/ })).toBeVisible();

  await finishQuiz(page);
  const heading = page.getByRole("heading", { name: "Results" });
  await expect(heading).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("checks an ordering question in its shown order", async ({ page }) => {
  await openQuiz(page);
  await page.locator(".wqf-navigator__item").nth(5).click();
  await page.getByRole("button", { name: "Check answer", exact: true }).click();
  await expect(page.locator(".wqf-feedback")).toBeVisible();
  // Graded items keep full contrast and drop their editing controls.
  await expect(page.locator(".wqf-ordering__controls")).toHaveCount(0);
  await expect(page.locator(".wqf-ordering__item .wqf-status-label").first()).toBeVisible();
});

test("no question overflows a 375px screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openQuiz(page);
  const total = 9;
  for (let index = 0; index < total; index += 1) {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `question ${index + 1}`).toBe(0);
    if (index < total - 1) {
      await page.getByRole("button", { name: "Next question" }).click();
    }
  }
});
