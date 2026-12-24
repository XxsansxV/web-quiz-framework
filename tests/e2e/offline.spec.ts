import { expect, test } from "@playwright/test";

test("the example site keeps working offline after the first visit", async ({ page, context }) => {
  await page.goto("/");
  // Wait until the service worker controls the page and has precached the site.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller === null) {
      await new Promise((resolve) => {
        navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true });
      });
    }
  });

  // A locale demo under this site (built without offline) must not remove
  // the parent site's worker.
  await page.goto("/fr/index.html");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.goto("/");
  const scopes = await page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistrations()).map(
      (registration) => new URL(registration.scope).pathname,
    ),
  );
  expect(scopes).toContain("/");

  await context.setOffline(true);
  await page.goto("/quizzes/showcase-json/");
  await page.getByRole("button", { name: "Start quiz" }).click();
  await page.locator("#wqf-q1-b").check();
  await page.getByRole("button", { name: "Check answer", exact: true }).click();
  await expect(page.locator(".wqf-feedback")).toContainText("Correct");

  await page.goto("/");
  await expect(page.locator(".wqf-quiz-card")).toHaveCount(4);
  await context.setOffline(false);
});
