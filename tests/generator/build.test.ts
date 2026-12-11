import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildSite, normalizeBasePath } from "../../src/generator";

const alphaQuiz = {
  schemaVersion: "1.0",
  id: "alpha-quiz",
  title: "Alpha Quiz",
  description: "A JSON quiz with media.",
  difficulty: "beginner",
  tags: ["demo"],
  questions: [
    {
      id: "q1",
      type: "single-choice",
      prompt: "Pick one.\n\n![pixel](./images/pixel.png)",
      options: [
        { id: "a", text: "A" },
        { id: "b", text: "B" },
      ],
      correctOptionId: "a",
    },
  ],
};

const betaMarkdown = [
  "---",
  'schemaVersion: "1.0"',
  "id: beta-quiz",
  "title: Beta Quiz",
  "---",
  "",
  "## True or false {#q1 type=true-false answer=true}",
  "",
  "Markdown works.",
].join("\n");

function writeWorkspace(dir: string, basePath = "/repo/"): void {
  writeFileSync(
    join(dir, "quiz.config.json"),
    JSON.stringify({
      title: "Sample Site",
      quizzesDir: "./quizzes",
      outDir: "./dist",
      basePath,
    }),
  );
  mkdirSync(join(dir, "quizzes", "images"), { recursive: true });
  writeFileSync(join(dir, "quizzes", "alpha.json"), JSON.stringify(alphaQuiz));
  writeFileSync(join(dir, "quizzes", "beta.md"), betaMarkdown);
  writeFileSync(join(dir, "quizzes", "images", "pixel.png"), "fake-image-bytes");
}

describe("normalizeBasePath", () => {
  it("normalizes base paths", () => {
    expect(normalizeBasePath("/")).toBe("/");
    expect(normalizeBasePath("")).toBe("/");
    expect(normalizeBasePath("repo")).toBe("/repo/");
    expect(normalizeBasePath("/repo")).toBe("/repo/");
    expect(normalizeBasePath("repo/")).toBe("/repo/");
  });
});

describe("buildSite", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-build-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("emits catalog, quiz pages, client bundles, KaTeX assets, and media", async () => {
    writeWorkspace(dir);
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);
    expect(result.quizzes).toBe(2);

    const dist = join(dir, "dist");
    expect(existsSync(join(dist, "index.html"))).toBe(true);
    expect(existsSync(join(dist, "quizzes", "alpha-quiz", "index.html"))).toBe(true);
    expect(existsSync(join(dist, "quizzes", "beta-quiz", "index.html"))).toBe(true);
    expect(existsSync(join(dist, "data", "catalog.json"))).toBe(true);
    // No math in this workspace: KaTeX assets are not emitted.
    expect(existsSync(join(dist, "assets", "katex", "katex.min.css"))).toBe(false);
    expect(existsSync(join(dist, "assets", ".vite", "manifest.json"))).toBe(true);

    const mediaDirectory = join(dist, "assets", "media", "alpha-quiz");
    expect(existsSync(mediaDirectory)).toBe(true);
    expect(readdirSync(mediaDirectory)).toHaveLength(1);
    expect(readdirSync(mediaDirectory)[0]).toMatch(/^[0-9a-f]{8}-pixel\.png$/);

    const catalog = JSON.parse(readFileSync(join(dist, "data", "catalog.json"), "utf8")) as {
      quizzes: { slug: string }[];
    };
    expect(catalog.quizzes.map((quiz) => quiz.slug).sort()).toEqual(["alpha-quiz", "beta-quiz"]);

    const catalogHtml = readFileSync(join(dist, "index.html"), "utf8");
    expect(catalogHtml).toContain('id="wqf-catalog-data"');
    expect(catalogHtml).toContain("/repo/assets/catalog-");
    expect(catalogHtml).toContain('rel="stylesheet"');
    expect(catalogHtml).toContain('rel="icon"');
    expect(catalogHtml).toContain("data:image/svg+xml");
    expect(catalogHtml).toContain('class="wqf-footer"');
    expect(catalogHtml).toContain("Built with");
    expect(catalogHtml).toContain("https://github.com/XxsansxV/web-quiz-framework");

    const quizHtml = readFileSync(join(dist, "quizzes", "alpha-quiz", "index.html"), "utf8");
    expect(quizHtml).toContain('id="wqf-quiz-data"');
    expect(quizHtml).toContain("/repo/assets/quiz-");
    expect(quizHtml).not.toContain("katex.min.css");
    expect(quizHtml).toContain("../../assets/media/alpha-quiz/");
  });

  it("respects an outDir override and base path", async () => {
    writeWorkspace(dir, "custom");
    const result = await buildSite({ cwd: dir, outDir: "public", basePath: "/deep/" });
    expect(result.ok).toBe(true);
    expect(result.outDir).toBe(join(dir, "public"));
    expect(readFileSync(join(dir, "public", "index.html"), "utf8")).toContain(
      "/deep/assets/catalog-",
    );
  });

  it("escapes embedded JSON so a quiz title cannot break out of the script tag", async () => {
    writeWorkspace(dir);
    writeFileSync(
      join(dir, "quizzes", "evil.md"),
      [
        "---",
        'schemaVersion: "1.0"',
        "id: evil-quiz",
        'title: "Evil \\"</script><script>alert(1)</script>\\""',
        "---",
        "",
        "## Q {#q1 type=true-false answer=true}",
        "",
        "Body",
      ].join("\n"),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);
    const html = readFileSync(join(dir, "dist", "quizzes", "evil-quiz", "index.html"), "utf8");
    expect(html).not.toContain("</script><script>alert(1)</script>");
    expect(html).toContain("\\u003c/script\\u003e");
  });

  it("resolves config-relative paths when -c points at another directory", async () => {
    const siteDir = join(dir, "site");
    mkdirSync(siteDir, { recursive: true });
    writeWorkspace(siteDir);
    const result = await buildSite({ cwd: dir, configPath: join("site", "quiz.config.json") });
    expect(result.ok).toBe(true);
    expect(existsSync(join(siteDir, "dist", "index.html"))).toBe(true);
  });

  it("wraps customCss into the overrides layer and links it", async () => {
    writeWorkspace(dir);
    mkdirSync(join(dir, "styles"), { recursive: true });
    writeFileSync(join(dir, "styles", "brand.css"), ".wqf-header__title { color: red; }");
    writeFileSync(join(dir, "styles", "extra.css"), ".wqf-footer { color: blue; }");
    writeFileSync(
      join(dir, "quiz.config.json"),
      JSON.stringify({
        title: "Sample Site",
        quizzesDir: "./quizzes",
        outDir: "./dist",
        customCss: ["./styles/brand.css", "./styles/extra.css"],
      }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);

    const customFiles = readdirSync(join(dir, "dist", "assets")).filter((name) =>
      name.startsWith("wqf-custom-"),
    );
    expect(customFiles).toHaveLength(1);
    const customFile = customFiles[0];
    if (customFile === undefined) {
      throw new Error("expected a custom CSS file");
    }
    const css = readFileSync(join(dir, "dist", "assets", customFile), "utf8");
    expect(css).toContain("@layer wqf-overrides");
    expect(css).toContain(".wqf-header__title { color: red; }");
    expect(css).toContain(".wqf-footer { color: blue; }");
    expect(css.indexOf(".wqf-header__title")).toBeLessThan(css.indexOf(".wqf-footer"));
    expect(readFileSync(join(dir, "dist", "index.html"), "utf8")).toContain(customFile);
  });

  it("fails when customCss does not exist", async () => {
    writeWorkspace(dir);
    writeFileSync(
      join(dir, "quiz.config.json"),
      JSON.stringify({
        quizzesDir: "./quizzes",
        outDir: "./dist",
        customCss: "./styles/missing.css",
      }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === "E_CUSTOM_CSS_NOT_FOUND")).toBe(true);
  });

  it("renders configured branding, footer, analytics, locale, and messages", async () => {
    writeWorkspace(dir);
    writeFileSync(join(dir, "logo.svg"), "<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    writeFileSync(
      join(dir, "quiz.config.json"),
      JSON.stringify({
        title: "Sample Site",
        quizzesDir: "./quizzes",
        outDir: "./dist",
        logo: "./logo.svg",
        footerLinks: [
          {
            label: "GitHub",
            href: "https://github.com/XxsansxV/web-quiz-framework",
            icon: "github",
          },
        ],
        analyticsSnippet: "<script>window.analytics = true;</script>",
        locale: "de",
        messages: { "catalog.search": "Suche" },
      }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);

    const dist = join(dir, "dist");
    const catalogHtml = readFileSync(join(dist, "index.html"), "utf8");
    expect(catalogHtml).toContain('lang="de"');
    expect(catalogHtml).toContain("Suche");
    expect(catalogHtml).toContain('href="https://github.com/XxsansxV/web-quiz-framework"');
    expect(catalogHtml).toContain('class="wqf-footer__link"');
    expect(catalogHtml).toContain("<svg");
    expect(catalogHtml).toContain("GitHub");
    expect(catalogHtml).toContain("window.analytics = true;");
    expect(catalogHtml).toContain('id="wqf-ui-data"');
    expect(catalogHtml).toContain('property="og:title"');
    expect(catalogHtml).toContain("<noscript");

    const catalogData = JSON.parse(readFileSync(join(dist, "data", "catalog.json"), "utf8")) as {
      logo?: string;
    };
    expect(catalogData.logo).toMatch(/^\/assets\/logo-[0-9a-f]{8}\.svg$/);
  });

  it("embeds quiz sources when includeSources is enabled", async () => {
    writeWorkspace(dir);
    writeFileSync(
      join(dir, "quiz.config.json"),
      JSON.stringify({
        quizzesDir: "./quizzes",
        outDir: "./dist",
        includeSources: true,
      }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);
    const catalog = JSON.parse(readFileSync(join(dir, "dist", "data", "catalog.json"), "utf8")) as {
      quizzes: { slug: string; source?: { format: string; text: string } }[];
    };
    const alpha = catalog.quizzes.find((entry) => entry.slug === "alpha-quiz");
    expect(alpha?.source?.format).toBe("json");
    expect(alpha?.source?.text).toContain("schemaVersion");
    const beta = catalog.quizzes.find((entry) => entry.slug === "beta-quiz");
    expect(beta?.source?.format).toBe("md");
  });

  it("copies and links a configured favicon", async () => {
    writeWorkspace(dir);
    writeFileSync(join(dir, "favicon.svg"), "<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    writeFileSync(
      join(dir, "quiz.config.json"),
      JSON.stringify({
        quizzesDir: "./quizzes",
        outDir: "./dist",
        favicon: "./favicon.svg",
      }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);

    const faviconFiles = readdirSync(join(dir, "dist", "assets")).filter((name) =>
      name.startsWith("favicon-"),
    );
    expect(faviconFiles).toHaveLength(1);
    expect(faviconFiles[0]).toMatch(/\.svg$/);
    expect(readFileSync(join(dir, "dist", "index.html"), "utf8")).toContain(faviconFiles[0]!);
  });

  it("emits KaTeX assets only when a quiz contains math", async () => {
    writeWorkspace(dir);
    writeFileSync(
      join(dir, "quizzes", "gamma.json"),
      JSON.stringify({
        schemaVersion: "1.0",
        id: "gamma-quiz",
        title: "Gamma Quiz",
        questions: [
          {
            id: "q1",
            type: "true-false",
            prompt: "Is $x^2$ a square?",
            correctAnswer: true,
          },
        ],
      }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);

    const dist = join(dir, "dist");
    expect(existsSync(join(dist, "assets", "katex", "katex.min.css"))).toBe(true);
    expect(readFileSync(join(dist, "quizzes", "gamma-quiz", "index.html"), "utf8")).toContain(
      "katex.min.css",
    );
    expect(readFileSync(join(dist, "quizzes", "alpha-quiz", "index.html"), "utf8")).not.toContain(
      "katex.min.css",
    );
  });

  it("applies per-quiz customCss only to that quiz's page", async () => {
    writeWorkspace(dir);
    writeFileSync(join(dir, "quizzes", "alpha.css"), ".wqf-question-card { border-color: red; }");
    writeFileSync(join(dir, "quizzes", "alpha-extra.css"), ".wqf-badge { color: blue; }");
    writeFileSync(
      join(dir, "quizzes", "alpha.json"),
      JSON.stringify({ ...alphaQuiz, customCss: ["./alpha.css", "./alpha-extra.css"] }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);

    const dist = join(dir, "dist");
    const quizCssFiles = readdirSync(join(dist, "assets")).filter((name) =>
      name.startsWith("wqf-quiz-custom-"),
    );
    expect(quizCssFiles).toHaveLength(1);
    const cssFile = quizCssFiles[0];
    if (cssFile === undefined) {
      throw new Error("expected a per-quiz CSS file");
    }
    const css = readFileSync(join(dist, "assets", cssFile), "utf8");
    expect(css).toContain("@layer wqf-overrides");
    expect(css).toContain(".wqf-question-card { border-color: red; }");
    expect(css).toContain(".wqf-badge { color: blue; }");
    expect(css.indexOf(".wqf-question-card")).toBeLessThan(css.indexOf(".wqf-badge"));
    expect(readFileSync(join(dist, "quizzes", "alpha-quiz", "index.html"), "utf8")).toContain(
      cssFile,
    );
    expect(readFileSync(join(dist, "quizzes", "beta-quiz", "index.html"), "utf8")).not.toContain(
      cssFile,
    );
  });

  it("applies a per-quiz color scheme to the quiz page only", async () => {
    writeWorkspace(dir);
    writeFileSync(
      join(dir, "quizzes", "alpha.json"),
      JSON.stringify({ ...alphaQuiz, settings: { colorScheme: "dark" } }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);
    const dist = join(dir, "dist");
    expect(readFileSync(join(dist, "quizzes", "alpha-quiz", "index.html"), "utf8")).toContain(
      'data-wqf-color-scheme="dark"',
    );
    expect(readFileSync(join(dist, "index.html"), "utf8")).toContain(
      'data-wqf-color-scheme="auto"',
    );
  });

  it("fails when a per-quiz customCss file is missing", async () => {
    writeWorkspace(dir);
    writeFileSync(
      join(dir, "quizzes", "alpha.json"),
      JSON.stringify({ ...alphaQuiz, customCss: "./missing.css" }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === "E_QUIZ_CUSTOM_CSS_NOT_FOUND")).toBe(
      true,
    );
  });

  it("fails on duplicate quiz slugs", async () => {
    writeWorkspace(dir);
    writeFileSync(
      join(dir, "quizzes", "alpha-copy.md"),
      [
        "---",
        'schemaVersion: "1.0"',
        "id: alpha-quiz",
        "title: Copy",
        "---",
        "",
        "## Q {#q1 type=true-false answer=true}",
        "",
        "Body",
      ].join("\n"),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === "E_DUPLICATE_SLUG")).toBe(true);
  });

  it("fails on missing local media", async () => {
    writeWorkspace(dir);
    writeFileSync(
      join(dir, "quizzes", "broken.json"),
      JSON.stringify({
        schemaVersion: "1.0",
        id: "broken-quiz",
        title: "Broken",
        questions: [
          {
            id: "q1",
            type: "true-false",
            prompt: "![missing](./nope.png)",
            correctAnswer: true,
          },
        ],
      }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === "E_MEDIA_NOT_FOUND")).toBe(true);
  });

  it("fails on invalid quizzes with schema diagnostics", async () => {
    writeWorkspace(dir);
    writeFileSync(
      join(dir, "quizzes", "invalid.json"),
      JSON.stringify({ schemaVersion: "1.0", id: "invalid", title: "Invalid", questions: [] }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.path === "questions")).toBe(true);
  });

  it("fails when the quizzes directory is missing", async () => {
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe("E_QUIZZES_DIR_NOT_FOUND");
  });

  describe("output directory safety", () => {
    it("refuses an output directory that contains the project", async () => {
      writeWorkspace(dir);
      for (const outDir of [".", "..", "quizzes"]) {
        const result = await buildSite({ cwd: dir, outDir });
        expect(result.ok).toBe(false);
        expect(result.diagnostics[0]?.code).toBe("E_UNSAFE_OUT_DIR");
      }
      expect(existsSync(join(dir, "quizzes", "alpha.json"))).toBe(true);
    });

    it("refuses a non-empty directory that no build created", async () => {
      writeWorkspace(dir);
      mkdirSync(join(dir, "dist"));
      writeFileSync(join(dir, "dist", "keep.txt"), "important");
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(false);
      expect(result.diagnostics[0]?.code).toBe("E_UNSAFE_OUT_DIR");
      expect(readFileSync(join(dir, "dist", "keep.txt"), "utf8")).toBe("important");
    });

    it("replaces its own earlier output", async () => {
      writeWorkspace(dir);
      expect((await buildSite({ cwd: dir })).ok).toBe(true);
      expect(existsSync(join(dir, "dist", ".wqf-build"))).toBe(true);
      expect((await buildSite({ cwd: dir })).ok).toBe(true);
    });
  });

  describe("per-quiz customCss safety", () => {
    function writeQuizCss(customCss: string): void {
      writeFileSync(
        join(dir, "quizzes", "alpha.json"),
        JSON.stringify({ ...alphaQuiz, customCss }),
      );
    }

    it("rejects stylesheets outside the quizzes directory", async () => {
      writeWorkspace(dir);
      writeFileSync(join(dir, "outside.css"), "body{}");
      writeQuizCss("../outside.css");
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(false);
      expect(result.diagnostics.map((entry) => entry.code)).toContain(
        "E_QUIZ_CUSTOM_CSS_OUTSIDE_ROOT",
      );
    });

    it("rejects files that are not stylesheets", async () => {
      writeWorkspace(dir);
      writeFileSync(join(dir, "quizzes", "secrets.env"), "TOKEN=x");
      writeQuizCss("./secrets.env");
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(false);
      expect(result.diagnostics.map((entry) => entry.code)).toContain("E_QUIZ_CUSTOM_CSS_TYPE");
    });
  });
});
