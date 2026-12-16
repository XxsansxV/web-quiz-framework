import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Uses a system Chromium when Playwright's own browsers are not installed
 * (CI installs them with `npx playwright install --with-deps chromium`).
 * Override with PLAYWRIGHT_CHROMIUM_EXECUTABLE.
 */
function chromiumExecutable(): string | undefined {
  const fromEnv = process.env["PLAYWRIGHT_CHROMIUM_EXECUTABLE"];
  if (fromEnv !== undefined) {
    return fromEnv;
  }
  // Only Playwright's own Chromium counts: the folder also holds Firefox
  // and WebKit when those were installed.
  const cache = join(homedir(), ".cache", "ms-playwright");
  if (existsSync(cache) && readdirSync(cache).some((name) => name.startsWith("chromium"))) {
    return undefined;
  }
  for (const candidate of [
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ]) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

const executablePath = chromiumExecutable();

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  timeout: 45_000,
  expect: { timeout: 5_000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    launchOptions: executablePath === undefined ? {} : { executablePath, args: ["--no-sandbox"] },
  },
  // Keep baseline names free of the project name (visual tests run on desktop only).
  snapshotPathTemplate: "{testDir}/{testFilePath}-snapshots/{arg}{-snapshotSuffix}{ext}",
  projects: [
    { name: "desktop" },
    // A phone: touch, Pixel 7's 412px viewport, and the collapsed layouts that
    // go with it (question sheet, filter disclosure, docs menu, matching selects).
    // The visual tests set their own desktop and phone viewports, so they run once.
    { name: "mobile", use: { ...devices["Pixel 7"] }, testIgnore: /visual\.spec\.ts$/ },
  ],
  webServer: {
    command:
      "npm run build:examples && npm run build:docs -- examples/dist/docs && node scripts/serve-static.mjs examples/dist 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: process.env["CI"] === undefined,
    timeout: 120_000,
  },
});
