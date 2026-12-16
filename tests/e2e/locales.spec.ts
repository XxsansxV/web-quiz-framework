import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("locale links resolve from quiz pages and between locale catalogs", async ({ page }) => {
  await page.goto("/quizzes/showcase-json/index.html");
  await page.getByRole("link", { name: "Français", exact: true }).click();
  await expect(page).toHaveURL(/\/fr\/index\.html$/);
  await page.goto("/fr/quizzes/showcase-json/index.html");
  await page.getByRole("link", { name: "العربية", exact: true }).click();
  await expect(page).toHaveURL(/\/ar\/index\.html$/);
  await page.goto("/ar/quizzes/showcase-json/index.html");
  await page.getByRole("link", { name: "English demo" }).click();
  await expect(page).toHaveURL(new URL("/index.html", page.url()).href);
});

test("the Arabic demo is translated and right to left", async ({ page }) => {
  await page.goto("/ar/index.html");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.getByPlaceholder("ابحث في الاختبارات…")).toBeVisible();
  await expect(page.locator(".wqf-quiz-card")).toHaveCount(3);
  // The layout mirrors: what comes first in the source sits further right.
  const search = await page.getByRole("searchbox").boundingBox();
  const filtersToggle = page.locator('[aria-controls="wqf-filter-panel"]');
  if (await filtersToggle.isVisible()) {
    // Phones: the search sits right of the Filters button, and the filters
    // panel fills its two columns from the right.
    const toggle = await filtersToggle.boundingBox();
    expect(search !== null && toggle !== null && search.x > toggle.x).toBe(true);
    await filtersToggle.click();
    const category = await page.getByLabel("الفئة").boundingBox();
    const second = await page.locator("#wqf-filter-panel select").nth(1).boundingBox();
    expect(category !== null && second !== null && category.x > second.x).toBe(true);
  } else {
    const category = await page.getByLabel("الفئة").boundingBox();
    expect(search !== null && category !== null && search.x > category.x).toBe(true);
  }

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);

  await page.goto("/ar/quizzes/showcase-json/index.html");
  await page.getByRole("button", { name: "بدء الاختبار" }).click();
  await page.locator("#wqf-q1-b").check();
  await page.getByRole("button", { name: "تحقق من الإجابة", exact: true }).click();
  await expect(page.locator(".wqf-feedback")).toContainText("صحيح");
  // Code stays left to right inside the right-to-left page.
  await expect(page.locator(".wqf-question-card pre").first()).toHaveCSS("direction", "ltr");
});

test("the French demo is translated and keeps its own progress", async ({ page }) => {
  await page.goto("/fr/index.html");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator(".wqf-quiz-card").first()).toContainText("Commencer le quiz");
  await page.goto("/fr/quizzes/showcase-json/index.html");
  await page.getByRole("button", { name: "Commencer le quiz" }).click();
  await page.locator("#wqf-q1-b").check();
  await page.getByRole("button", { name: "Vérifier la réponse", exact: true }).click();
  await expect(page.locator(".wqf-feedback")).toContainText("Correct");

  // Each base path has its own storage namespace, so the English demo is untouched.
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys.some((key) => key.startsWith("wqf@/fr/:progress:v1:showcase-json"))).toBe(true);
  expect(keys.some((key) => key.startsWith("wqf:progress:v1:showcase-json"))).toBe(false);
});
