import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { isTouchOnly } from "./helpers";

/**
 * Keyboard-only runs: no clicks, no Tab hunting. Every step from the intro
 * to the results is one key or one combination (docs/DESIGN.md).
 */
const QUIZ = "/quizzes/showcase-json/index.html";

/** Opens the quiz and waits until it is interactive (its key handlers attached). */
async function gotoQuiz(page: Page): Promise<void> {
  await page.goto(QUIZ);
  await expect(page.getByRole("button", { name: "Start quiz" })).toBeVisible();
}

async function primary(page: Page): Promise<void> {
  await page.keyboard.press("ControlOrMeta+Enter");
}

async function expectQuestion(page: Page, number: number): Promise<void> {
  await expect(
    page.getByRole("heading", { name: new RegExp(`^Question ${number}\\b`) }),
  ).toBeVisible();
}

/** Ctrl/Cmd + Enter twice: check the answer, then go on. */
async function checkAndContinue(page: Page): Promise<void> {
  await primary(page);
  await expect(page.locator(".wqf-feedback")).toBeVisible();
  await primary(page);
}

test("answers every question type and finishes with the keyboard alone", async ({ page }) => {
  await gotoQuiz(page);
  // The hint is for keyboards: touch-only devices don't show it.
  const hint = page.getByText("for keyboard shortcuts");
  await ((await isTouchOnly(page)) ? expect(hint).toBeHidden() : expect(hint).toBeVisible());
  await primary(page); // Start quiz
  await expectQuestion(page, 1);

  // single-choice, multi-select, true-false: digits choose options.
  await page.keyboard.press("2");
  await expect(page.locator("#wqf-q1-b")).toBeChecked();
  await checkAndContinue(page);
  await expectQuestion(page, 2);
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await checkAndContinue(page);
  await expectQuestion(page, 3);
  await page.keyboard.press("1");
  await checkAndContinue(page);

  // short-answer: focus starts in the text box.
  await expectQuestion(page, 4);
  await page.keyboard.type("Content-Type");
  await checkAndContinue(page);

  // long-answer (self-assessed): write, reveal, tick the rubric, confirm.
  await expectQuestion(page, 5);
  await page.keyboard.type("Build time compilation ships smaller and faster pages.");
  await primary(page); // Show the sample answer; focus moves to the rubric.
  const criterion = page.getByRole("checkbox", { name: /smaller client bundle/ });
  await expect(criterion).toBeFocused();
  await page.keyboard.press("1");
  await page.keyboard.press("2");
  await expect(criterion).toBeChecked();
  await checkAndContinue(page); // Confirm, then next.

  // ordering: checked in the shown order.
  await expectQuestion(page, 6);
  await checkAndContinue(page);

  // matching: Enter on a left card, Enter on a right card, three times.
  // At 640px and below each item is a select: type to choose, Tab onward.
  await expectQuestion(page, 7);
  const selects = page.locator(".wqf-matching--select select");
  if ((await selects.count()) > 0) {
    await expect(selects.nth(0)).toBeFocused();
    for (const [index, start] of ["Checks", "Translates", "Generates"].entries()) {
      await page.keyboard.type(start);
      await expect(selects.nth(index).locator("option:checked")).toHaveText(
        new RegExp(`^${start}`),
      );
      if (index < 2) {
        await page.keyboard.press("Tab");
        await expect(selects.nth(index + 1)).toBeFocused();
      }
    }
  } else {
    // Wait for focus to move between columns, as a person would see it move.
    for (let pair = 0; pair < 3; pair += 1) {
      await page.keyboard.press("Enter");
      await expect(page.locator(".wqf-matching__card--right:focus")).toHaveCount(1);
      await page.keyboard.press("Enter");
      if (pair < 2) {
        await expect(page.locator(".wqf-matching__card--left:focus")).toHaveCount(1);
      }
    }
  }
  await checkAndContinue(page);

  // terminal-output: like single-choice.
  await expectQuestion(page, 8);
  await page.keyboard.press("1");
  await checkAndContinue(page);

  // cloze: type, Arrow Down to the next blank, type.
  await expectQuestion(page, 9);
  await page.keyboard.type("443");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("https");
  await primary(page); // Check
  await expect(page.locator(".wqf-feedback")).toBeVisible();
  await primary(page); // Finish: everything is answered and checked.

  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
});

test("skips ahead, goes back, and confirms finishing with the keyboard", async ({ page }) => {
  await gotoQuiz(page);
  await primary(page);
  await expectQuestion(page, 1);
  await primary(page); // Nothing chosen: skip to question 2.
  await expectQuestion(page, 2);
  await page.keyboard.press("Shift+Enter");
  await expectQuestion(page, 1);

  // A digit typed in a text box stays text.
  for (let step = 0; step < 3; step += 1) {
    await primary(page);
  }
  await expectQuestion(page, 4);
  await page.keyboard.type("1");
  await expect(page.getByRole("textbox")).toHaveValue("1");

  // Skip to the end; finishing with unanswered questions asks first.
  for (let step = 0; step < 10; step += 1) {
    if (await page.getByRole("dialog", { name: "Finish the quiz?" }).isVisible()) {
      break;
    }
    await primary(page);
  }
  const confirm = page.getByRole("dialog", { name: "Finish the quiz?" });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByRole("button", { name: "Keep answering" })).toBeFocused();
  await primary(page); // Finish anyway
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
});

test("lists the shortcuts on ?", async ({ page }) => {
  await gotoQuiz(page);
  await page.keyboard.press("?");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("row", { name: /Main action/ })).toBeVisible();
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(scan.violations.map((violation) => violation.id)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("studies flashcards with the keyboard", async ({ page }) => {
  await gotoQuiz(page);
  await page.getByRole("button", { name: "Study with flashcards" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await expect(page.getByRole("heading", { name: "Correct answer" })).toBeVisible();
  await page.keyboard.press("3");
  await expect(page.getByRole("heading", { name: "Correct answer" })).toHaveCount(0);
});
