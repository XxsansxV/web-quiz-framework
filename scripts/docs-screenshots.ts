/**
 * Captures the screenshots used in README.md and the docs (docs/images/).
 *
 *   npm run build:examples && npm run docs:screenshots
 *
 * Serves examples/dist on a free local port and drives the showcase quiz with
 * the keyboard shortcuts. Rerun after UI, theme, or logo changes.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "examples", "dist");
const outDir = join(root, "docs", "images");
const QUIZ = "quizzes/showcase-json/index.html";

const DESKTOP: BrowserContextOptions = {
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1.5,
};
const PHONE: BrowserContextOptions = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
};

async function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => {
        resolvePort(typeof address === "object" && address !== null ? address.port : 0);
      });
    });
  });
}

async function launch(): Promise<Browser> {
  try {
    return await chromium.launch();
  } catch (error) {
    // No Playwright-managed Chromium: fall back to a system one.
    const system = ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"];
    const executablePath = process.env["WQF_CHROMIUM"] ?? system.find((path) => existsSync(path));
    if (executablePath === undefined) {
      throw error;
    }
    return chromium.launch({ executablePath });
  }
}

/** Waits for fonts and the end of transitions, then saves `docs/images/<name>.png`. */
async function shoot(page: Page, name: string): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((animation) => animation.finished));
  });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  console.log(`docs/images/${name}.png`);
}

async function primary(page: Page): Promise<void> {
  await page.keyboard.press("Control+Enter");
}

async function expectQuestion(page: Page, number: number): Promise<void> {
  await page
    .getByRole("heading", { name: new RegExp(`^Question ${number}\\b`) })
    .waitFor({ state: "visible" });
}

/** Starts the showcase quiz from its intro page. */
async function startQuiz(page: Page, base: string): Promise<void> {
  await page.goto(`${base}${QUIZ}`);
  await page.getByRole("button", { name: "Start quiz" }).waitFor();
  await primary(page);
  await expectQuestion(page, 1);
}

/** Answers question 1 correctly and checks it, showing the immediate feedback. */
async function answerFirst(page: Page): Promise<void> {
  await page.keyboard.press("2");
  await primary(page);
  await page.locator(".wqf-feedback").waitFor();
}

/** Goes to question `number` (1-based) with the keyboard, checking nothing on the way. */
async function goTo(page: Page, from: number, number: number): Promise<void> {
  for (let current = from; current < number; current += 1) {
    await page.getByRole("button", { name: "Next question", exact: true }).click();
    await expectQuestion(page, current + 1);
  }
}

async function main(): Promise<void> {
  if (!existsSync(join(site, "index.html"))) {
    throw new Error("examples/dist is missing: run `npm run build:examples` first.");
  }
  mkdirSync(outDir, { recursive: true });
  const port = await freePort();
  const server = spawn(
    process.execPath,
    [join(root, "scripts", "serve-static.mjs"), site, String(port)],
    {
      stdio: "ignore",
    },
  );
  const base = `http://127.0.0.1:${port}/`;
  const browser = await launch();
  try {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await fetch(base);
        break;
      } catch (error) {
        if (attempt > 50) {
          throw error;
        }
        await new Promise((done) => setTimeout(done, 100));
      }
    }

    // Light, desktop.
    const light = await browser.newContext({ ...DESKTOP, colorScheme: "light" });
    let page = await light.newPage();
    await page.goto(base);
    await page.locator(".wqf-quiz-card").first().waitFor();
    await shoot(page, "catalog");

    await startQuiz(page, base);
    await answerFirst(page);
    await shoot(page, "question");

    // Answer most of the quiz for a realistic results page.
    await primary(page); // next
    await expectQuestion(page, 2);
    for (const key of ["1", "3", "4"]) {
      await page.keyboard.press(key);
    }
    await primary(page);
    await primary(page);
    await expectQuestion(page, 3);
    await page.keyboard.press("2");
    await primary(page);
    await primary(page);
    await expectQuestion(page, 4);
    await page.getByRole("textbox").fill("Content-Type");
    await primary(page);
    await primary(page);
    await expectQuestion(page, 5);
    // Long answer: write, reveal the self-assessment, tick both criteria, confirm.
    await page
      .getByRole("textbox")
      .fill("Compiling Markdown at build time ships a smaller client bundle and sanitized HTML.");
    await primary(page);
    await page.locator(".wqf-assessment input[type=checkbox]").first().waitFor();
    await page.keyboard.press("1");
    await page.keyboard.press("2");
    await primary(page);
    await page.locator(".wqf-feedback").waitFor();
    await primary(page);
    await expectQuestion(page, 6);
    await goTo(page, 6, 8);
    await page.keyboard.press("1");
    await primary(page);
    await primary(page);
    await expectQuestion(page, 9);
    const blanks = page.locator(".wqf-cloze__input");
    await blanks.nth(0).fill("443");
    await blanks.nth(1).fill("https");
    await primary(page);
    await page.locator(".wqf-feedback").waitFor();
    await primary(page); // finish
    const confirm = page.getByRole("button", { name: "Finish anyway" });
    await confirm
      .or(page.getByRole("heading", { name: "Results" }))
      .first()
      .waitFor();
    if (await confirm.isVisible()) {
      await primary(page);
    }
    await page.getByRole("heading", { name: "Results" }).waitFor();
    await shoot(page, "results");
    await light.close();

    // Dark, desktop: the ordering question.
    const dark = await browser.newContext({ ...DESKTOP, colorScheme: "dark" });
    page = await dark.newPage();
    await startQuiz(page, base);
    await goTo(page, 1, 6);
    await page.locator(".wqf-ordering__item").first().focus();
    await page.keyboard.press("Alt+ArrowDown");
    await shoot(page, "question-dark");
    await dark.close();

    // Arabic, desktop: the right-to-left interface around the English quiz (`lang: en`).
    const arabic = await browser.newContext({ ...DESKTOP, colorScheme: "light" });
    page = await arabic.newPage();
    await page.goto(`${base}ar/${QUIZ}`);
    await page.locator(".wqf-intro-screen").waitFor();
    await primary(page);
    await page.locator("#wqf-question-q1").waitFor();
    await answerFirst(page);
    await shoot(page, "question-rtl");
    await arabic.close();

    // Phone, light: question 1 with its feedback.
    const phone = await browser.newContext({ ...PHONE, colorScheme: "light" });
    page = await phone.newPage();
    await startQuiz(page, base);
    await answerFirst(page);
    await shoot(page, "phone");
    await phone.close();
  } finally {
    await browser.close();
    server.kill();
  }
}

await main();
