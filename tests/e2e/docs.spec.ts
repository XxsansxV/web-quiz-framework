import { expect, test } from "@playwright/test";

test("collapses the docs nav on mobile and remembers the desktop sidebar state", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/docs/guide.html");
  const nav = page.locator("#wqf-docs-menu");
  await expect(nav).toBeHidden();

  // The fixed menu overlay opens even when the page is scrolled.
  await page.mouse.wheel(0, 1200);
  await page.getByRole("button", { name: "Toggle documentation menu" }).click();
  await expect(nav).toBeVisible();
  await expect(page.locator(".wqf-docs-nav")).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/docs/guide.html");
  await expect(page.locator("#wqf-docs-nav-links")).toBeVisible();
  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  await expect(page.locator("body")).toHaveClass(/wqf-docs-nav-collapsed/);
  await page.reload();
  await expect(page.locator("body")).toHaveClass(/wqf-docs-nav-collapsed/);
});

test("docs site renders, searches, links, and copies code", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://127.0.0.1:4173",
  });
  await page.goto("/docs/schema.html");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Quiz Schema & Authoring Specification",
  );

  // On phones the search and the table of contents are in the menu.
  const menu = page.getByRole("button", { name: "Toggle documentation menu" });
  const phone = await menu.isVisible();
  if (phone) {
    await menu.click();
  }

  // Sidebar search filters the generated index.
  await page.getByPlaceholder("Search docs…").fill("rehype-sanitize");
  await expect(page.locator("#wqf-docs-search-results li").first()).toBeVisible();

  // Table-of-contents anchors deep-link into the page.
  await page.locator(".wqf-docs-toc__link").nth(1).click();
  await expect(page).toHaveURL(/#.+/);
  if (phone && (await menu.getAttribute("aria-expanded")) === "true") {
    await menu.click();
  }

  // Code blocks get copy buttons.
  const copy = page.locator(".wqf-docs-copy").first();
  await copy.click();
  await expect(copy).toHaveText("Copied");

  // Previous/next pager follows the nav order.
  await page.locator(".wqf-docs-pager__link--next").click();
  await expect(page).toHaveURL(/architecture\.html$/);
});
