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

  await page.getByText("Filters", { exact: true }).click();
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

  const source = page.locator(".wqf-quiz-card__source").first();
  await source.locator("summary").click();
  await expect(source.locator("pre")).toContainText("schemaVersion");

  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("radio", { name: "Dark", exact: true }).check();
  await expect(page.locator("html")).toHaveAttribute("data-wqf-color-scheme", "dark");

  // Clicking outside the panel closes it.
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await expect(page.locator("#wqf-settings-panel")).toHaveCount(0);
});

test("the catalog feedback preference applies to a newly started quiz", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("radio", { name: /^Deferred/ }).check();
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Start quiz" }).first().click();
  await page.getByRole("button", { name: "Start test" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("radio", { name: /^Deferred/ })).toBeChecked();
});
