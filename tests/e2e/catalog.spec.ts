import { expect, test } from "@playwright/test";

test("filters the catalog and toggles the color scheme", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "web-quiz-framework Examples",
  );

  const cards = page.locator(".wqf-quiz-card");
  await expect(cards).toHaveCount(2);

  await page.getByPlaceholder("Search by title").fill("Markdown");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Showcase Quiz (Markdown)");
  await page.getByPlaceholder("Search by title").fill("");

  await page.getByLabel("Category").selectOption("Web Engineering");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Showcase Quiz (JSON)");
  await page.getByRole("button", { name: "Remove filter: Category: Web Engineering" }).click();
  await expect(cards).toHaveCount(2);

  await page.getByLabel("Difficulty").selectOption("intermediate");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Showcase Quiz (Markdown)");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(cards).toHaveCount(2);

  await page.getByLabel("Tag").selectOption("json");
  await expect(cards).toHaveCount(1);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(cards).toHaveCount(2);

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
