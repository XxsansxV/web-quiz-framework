import { expect, test } from "@playwright/test";
import { finishQuiz, openQuiz, showCatalogFilters } from "./helpers";

test("the JSON and Markdown illustrations fill wide cover panels", async ({ page }) => {
  await page.goto("/");
  const covers = page.locator("img.wqf-quiz-card__art");
  await expect(covers).toHaveCount(2);
  for (const cover of await covers.all()) {
    await cover.scrollIntoViewIfNeeded();
    await expect(cover).toHaveJSProperty("complete", true);
    expect(await cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(
      0,
    );
    const bounds = await cover.boundingBox();
    expect((bounds?.width ?? 0) / (bounds?.height ?? 1)).toBeGreaterThan(2.5);
  }
});

test("filters the catalog and toggles the color scheme", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "web-quiz-framework Examples",
  );

  const cards = page.locator(".wqf-quiz-card");
  await expect(cards).toHaveCount(3);

  await page.getByRole("searchbox").fill("Markdown");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Showcase Quiz (Markdown)");
  await page.getByRole("searchbox").fill("");

  await showCatalogFilters(page);
  await page.getByLabel("Category").selectOption("Web Engineering");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Showcase Quiz (JSON)");
  await page.getByRole("button", { name: "Remove filter: Category: Web Engineering" }).click();
  await expect(cards).toHaveCount(3);

  await showCatalogFilters(page);
  await page.getByLabel("Difficulty").selectOption("intermediate");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Showcase Quiz (Markdown)");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(cards).toHaveCount(3);

  await showCatalogFilters(page);
  await page.getByLabel("Tag").selectOption("json");
  await expect(cards).toHaveCount(1);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(cards).toHaveCount(3);

  // The source opens in a dialog instead of growing the card.
  await page.locator(".wqf-quiz-card__source").first().click();
  await expect(page.locator(".wqf-source-dialog pre")).toContainText("schemaVersion");
  await page.keyboard.press("Escape");
  await expect(page.locator(".wqf-source-dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("radio", { name: "Dark", exact: true }).check();
  await expect(page.locator("html")).toHaveAttribute("data-wqf-color-scheme", "dark");

  // Escape closes the settings dialog.
  await page.keyboard.press("Escape");
  await expect(page.locator("#wqf-settings-panel")).toHaveCount(0);
});

test("the catalog feedback preference applies to a newly started quiz", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("radio", { name: /^Deferred/ }).check();
  await page.keyboard.press("Escape");

  await page.locator(".wqf-quiz-card__link").first().click();
  await page.getByRole("button", { name: "Start quiz" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("radio", { name: /^Deferred/ })).toBeChecked();
});

test("phones get a filter disclosure and no horizontal scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Filters" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByLabel("Category")).toBeVisible();
  // The open panel stays compact instead of filling the screen.
  const panel = await page.locator("#wqf-filter-panel").boundingBox();
  expect(panel?.height ?? 0).toBeLessThan(200);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("the catalog progress bar counts finished quizzes once one is started", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page.locator(".wqf-catalog-progress")).toHaveCount(0);

  await openQuiz(page);
  await finishQuiz(page);
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();

  await page.goto("/index.html");
  const progress = page.locator(".wqf-catalog-progress");
  await expect(progress).toContainText("1 of 3 quizzes completed");
  await expect(progress.locator(".wqf-progress__bar")).toHaveAttribute("style", /width: 33\.3/);
});
