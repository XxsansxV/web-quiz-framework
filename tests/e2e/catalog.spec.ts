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
  const categoryGroup = page.getByRole("group", { name: "Filter by category" });
  await categoryGroup.getByRole("button", { name: "Web Engineering" }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Showcase Quiz (JSON)");
  await categoryGroup.getByRole("button", { name: "All", exact: true }).click();

  const difficultyGroup = page.getByRole("group", { name: "Filter by difficulty" });
  await difficultyGroup.getByRole("button", { name: "intermediate" }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Showcase Quiz (Markdown)");
  await difficultyGroup.getByRole("button", { name: "All", exact: true }).click();

  await page.getByLabel("Tag").selectOption("json");
  await expect(cards).toHaveCount(1);
  await page.getByLabel("Tag").selectOption("all");

  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-wqf-color-scheme", "dark");
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-wqf-color-scheme", "light");
});
