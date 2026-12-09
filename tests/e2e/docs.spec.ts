import { expect, test } from "@playwright/test";

test("docs site renders, searches, links, and copies code", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://127.0.0.1:4173",
  });
  await page.goto("/docs/schema.html");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Quiz Schema & Authoring Specification",
  );

  // Sidebar search filters the generated index.
  await page.getByPlaceholder("Search docs…").fill("rehype-sanitize");
  await expect(page.locator("#wqf-docs-search-results li").first()).toBeVisible();

  // Code blocks get copy buttons.
  const copy = page.locator(".wqf-docs-copy").first();
  await copy.click();
  await expect(copy).toHaveText("Copied");

  // Table-of-contents anchors deep-link into the page.
  await page.locator(".wqf-docs-toc__link").nth(1).click();
  await expect(page).toHaveURL(/#.+/);

  // Previous/next pager follows the nav order.
  await page.locator(".wqf-docs-pager__link--next").click();
  await expect(page).toHaveURL(/architecture\.html$/);
});
