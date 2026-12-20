import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildSite, checkSite, createBuildCache, normalizeBasePath } from "../../src/generator";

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
    expect(quizHtml).toContain('id="wqf-quiz-key"');
    expect(quizHtml).toContain("/repo/assets/quiz-");
    expect(quizHtml).not.toContain("katex.min.css");
    expect(quizHtml).toContain("../../assets/media/alpha-quiz/");
  });

  describe("custom catalog filters", () => {
    function writeFiltered(
      catalogFilters: unknown[],
      filters: { alpha?: unknown; beta?: unknown; gamma?: unknown },
    ): void {
      writeWorkspace(dir);
      const config = JSON.parse(readFileSync(join(dir, "quiz.config.json"), "utf8")) as object;
      writeFileSync(join(dir, "quiz.config.json"), JSON.stringify({ ...config, catalogFilters }));
      const quiz = (id: string, value: unknown): string =>
        JSON.stringify({
          ...alphaQuiz,
          id,
          title: id,
          questions: [{ id: "q1", type: "true-false", prompt: "P", correctAnswer: true }],
          ...(value === undefined ? {} : { filters: value }),
        });
      writeFileSync(join(dir, "quizzes", "alpha.json"), quiz("alpha-quiz", filters.alpha));
      writeFileSync(join(dir, "quizzes", "gamma.json"), quiz("gamma-quiz", filters.gamma));
    }

    it("lists the values quizzes use, in the declared order or sorted naturally", async () => {
      writeFiltered(
        [
          { key: "grade", label: "Grade", values: ["K", "1", "2", "10", "11"] },
          { key: "subject", label: "Subject" },
          { key: "unused", label: "Never used" },
        ],
        {
          alpha: { grade: [10, "K"], subject: "Physics" },
          gamma: { grade: 2, subject: ["Math", "Algebra 10", "Algebra 2"] },
        },
      );
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(true);
      const catalog = JSON.parse(
        readFileSync(join(dir, "dist", "data", "catalog.json"), "utf8"),
      ) as { filters: unknown; quizzes: { slug: string; filters?: unknown }[] };
      expect(catalog.filters).toEqual([
        { key: "grade", label: "Grade", values: ["K", "2", "10"] },
        {
          key: "subject",
          label: "Subject",
          values: ["Algebra 2", "Algebra 10", "Math", "Physics"],
        },
      ]);
      const bySlug = Object.fromEntries(catalog.quizzes.map((quiz) => [quiz.slug, quiz.filters]));
      expect(bySlug).toEqual({
        "alpha-quiz": { grade: ["10", "K"], subject: ["Physics"] },
        "beta-quiz": undefined,
        "gamma-quiz": { grade: ["2"], subject: ["Math", "Algebra 10", "Algebra 2"] },
      });
    });

    it("rejects filters the config doesn't declare, and values it doesn't list", async () => {
      writeFiltered([{ key: "grade", label: "Grade", values: ["6", "7"] }], {
        alpha: { grade: "Seven" },
        gamma: { grde: "7" },
      });
      const result = await checkSite({ cwd: dir });
      expect(result.ok).toBe(false);
      expect(result.diagnostics).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: "E_UNKNOWN_FILTER_VALUE",
            file: join("quizzes", "alpha.json"),
            path: "filters.grade",
            message: expect.stringContaining("allowed: 6, 7"),
          }),
          expect.objectContaining({
            code: "E_UNKNOWN_FILTER",
            file: join("quizzes", "gamma.json"),
            path: "filters.grde",
            message: expect.stringContaining("declared: grade"),
          }),
        ]),
      );
    });

    it("asks for catalogFilters when a quiz uses filters and the config has none", async () => {
      writeFiltered([], { alpha: { grade: "7" } });
      const result = await checkSite({ cwd: dir });
      expect(result.diagnostics).toContainEqual(
        expect.objectContaining({
          code: "E_UNKNOWN_FILTER",
          message: expect.stringContaining('add it to "catalogFilters"'),
        }),
      );
    });
  });

  it("carries a quiz's lang to its page data and catalog card", async () => {
    writeWorkspace(dir);
    writeFileSync(
      join(dir, "quizzes", "alpha.json"),
      JSON.stringify({
        ...alphaQuiz,
        lang: "ar",
        questions: [{ id: "q1", type: "true-false", prompt: "P", correctAnswer: true }],
      }),
    );
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);
    const catalog = JSON.parse(readFileSync(join(dir, "dist", "data", "catalog.json"), "utf8")) as {
      quizzes: { slug: string; lang?: string }[];
    };
    expect(Object.fromEntries(catalog.quizzes.map((quiz) => [quiz.slug, quiz.lang]))).toEqual({
      "alpha-quiz": "ar",
      "beta-quiz": undefined,
    });
    const quizHtml = readFileSync(join(dir, "dist", "quizzes", "alpha-quiz", "index.html"), "utf8");
    expect(quizHtml).toContain('"lang":"ar"');
    // The page itself keeps the site's locale; only the quiz's text is marked.
    expect(quizHtml).toContain('<html lang="en" dir="ltr"');
  });

  it("rejects a --base that is not a plain URL path", async () => {
    writeWorkspace(dir);
    const result = await buildSite({ cwd: dir, basePath: "https://example.com/q/" });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      "E_INVALID_BASE_PATH",
    ]);
    expect(result.diagnostics[0]?.message).toMatch(/^--base must be a URL path/);
    expect(existsSync(join(dir, "dist"))).toBe(false);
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

  it("passes catalogProgress to the catalog, and leaves it out when off", async () => {
    const progressFor = async (config: object): Promise<string | undefined> => {
      writeWorkspace(dir);
      writeFileSync(
        join(dir, "quiz.config.json"),
        JSON.stringify({ quizzesDir: "./quizzes", outDir: "./dist", ...config }),
      );
      expect((await buildSite({ cwd: dir })).ok).toBe(true);
      const catalog = JSON.parse(
        readFileSync(join(dir, "dist", "data", "catalog.json"), "utf8"),
      ) as { progress?: string };
      return catalog.progress;
    };
    expect(await progressFor({})).toBe("completed");
    expect(await progressFor({ catalogProgress: "passed" })).toBe("passed");
    expect(await progressFor({ catalogProgress: false })).toBeUndefined();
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

    it("refuses another static site that has index.html and assets/ but no marker", async () => {
      writeWorkspace(dir);
      mkdirSync(join(dir, "dist", "assets"), { recursive: true });
      writeFileSync(join(dir, "dist", "index.html"), "<h1>My portfolio</h1>");
      writeFileSync(join(dir, "dist", "assets", "photo.jpg"), "irreplaceable");
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(false);
      expect(result.diagnostics[0]?.code).toBe("E_UNSAFE_OUT_DIR");
      expect(result.diagnostics[0]?.message).toContain(".wqf-build");
      expect(readFileSync(join(dir, "dist", "assets", "photo.jpg"), "utf8")).toBe("irreplaceable");
    });

    it("refuses a directory whose marker is not a regular file", async () => {
      writeWorkspace(dir);
      mkdirSync(join(dir, "dist", ".wqf-build"), { recursive: true });
      writeFileSync(join(dir, "dist", "keep.txt"), "important");
      const result = await buildSite({ cwd: dir });
      expect(result.diagnostics[0]?.code).toBe("E_UNSAFE_OUT_DIR");
      expect(existsSync(join(dir, "dist", "keep.txt"))).toBe(true);
    });

    it("builds into an empty existing directory", async () => {
      writeWorkspace(dir);
      mkdirSync(join(dir, "dist"));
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

    it("rejects a symlink inside the quizzes directory that leads outside it", async () => {
      writeWorkspace(dir);
      writeFileSync(join(dir, "outside.css"), ":root { --wqf-accent: #ff00ff; }");
      symlinkSync(join(dir, "outside.css"), join(dir, "quizzes", "linked.css"));
      writeQuizCss("./linked.css");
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

  describe("per-quiz socialImage", () => {
    function writeQuizSocialImage(socialImage: string): void {
      writeFileSync(
        join(dir, "quizzes", "alpha.json"),
        JSON.stringify({ ...alphaQuiz, socialImage }),
      );
    }

    function writeSocialWorkspace(withSiteUrl: boolean): void {
      writeWorkspace(dir);
      writeFileSync(join(dir, "quizzes", "card.png"), "quiz-image-bytes");
      writeFileSync(join(dir, "site.png"), "site-image-bytes");
      const config = JSON.parse(readFileSync(join(dir, "quiz.config.json"), "utf8")) as object;
      writeFileSync(
        join(dir, "quiz.config.json"),
        JSON.stringify({
          ...config,
          socialImage: "./site.png",
          ...(withSiteUrl ? { siteUrl: "https://example.com" } : {}),
        }),
      );
      writeQuizSocialImage("./card.png");
    }

    it("fails when the image file is missing", async () => {
      writeWorkspace(dir);
      writeQuizSocialImage("./missing.png");
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(false);
      const diagnostic = result.diagnostics.find(
        (entry) => entry.code === "E_QUIZ_SOCIAL_IMAGE_NOT_FOUND",
      );
      expect(diagnostic).toBeDefined();
      expect(diagnostic?.path).toBe("socialImage");
    });

    it("rejects images that are not PNG, JPG or WebP", async () => {
      writeWorkspace(dir);
      writeFileSync(join(dir, "quizzes", "card.gif"), "not-an-og-image");
      writeQuizSocialImage("./card.gif");
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(false);
      expect(result.diagnostics.map((entry) => entry.code)).toContain("E_QUIZ_SOCIAL_IMAGE_TYPE");
    });

    it("rejects images outside the quizzes directory", async () => {
      writeWorkspace(dir);
      writeFileSync(join(dir, "outside.png"), "outside-bytes-yo");
      writeQuizSocialImage("../outside.png");
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(false);
      expect(result.diagnostics.map((entry) => entry.code)).toContain(
        "E_QUIZ_SOCIAL_IMAGE_OUTSIDE_ROOT",
      );
    });

    it("rejects a symlink inside the quizzes directory that leads outside it", async () => {
      writeWorkspace(dir);
      writeFileSync(join(dir, "outside.png"), "outside-bytes-hehehe");
      symlinkSync(join(dir, "outside.png"), join(dir, "quizzes", "linked.png"));
      writeQuizSocialImage("./linked.png");
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(false);
      expect(result.diagnostics.map((entry) => entry.code)).toContain(
        "E_QUIZ_SOCIAL_IMAGE_OUTSIDE_ROOT",
      );
    });

    it("warns once per file when a social image is set without siteUrl", async () => {
      writeSocialWorkspace(false);
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(true); // warnings shouldn't fail the build
      const warnings = result.diagnostics.filter(
        (entry) => entry.code === "W_SOCIAL_IMAGE_NO_SITE_URL",
      );
      expect(warnings.map((warning) => [warning.file, warning.path])).toEqual([
        ["quiz.config.json", "socialImage"],
        ["quizzes/alpha.json", "socialImage"],
      ]);
      expect(warnings.every((warning) => warning.severity === "warning")).toBe(true);
    });

    it("does not warn when siteUrl is set", async () => {
      writeSocialWorkspace(true);
      const result = await buildSite({ cwd: dir });
      expect(result.ok).toBe(true);
      expect(result.diagnostics.some((entry) => entry.code === "W_SOCIAL_IMAGE_NO_SITE_URL")).toBe(
        false,
      );
    });
  });
});

describe("buildSite with a build cache (wqf dev)", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-cache-test-"));
    writeWorkspace(dir, "/");
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("reuses unchanged quizzes and the client bundle, and picks up edits", async () => {
    const cache = createBuildCache();
    const first = await buildSite({ cwd: dir, cache });
    expect(first.ok).toBe(true);
    expect(cache.compiled.size).toBe(2);
    const clientDir = cache.client?.dir;
    expect(clientDir).toBeDefined();
    const cachedAlpha = [...cache.compiled.values()].find(
      (entry) => entry.quiz.id === "alpha-quiz",
    );

    writeFileSync(
      join(dir, "quizzes", "beta.md"),
      betaMarkdown.replace("Markdown works.", "Markdown still works."),
    );
    const second = await buildSite({ cwd: dir, cache });
    expect(second.ok).toBe(true);
    // The edited quiz recompiled (its old entry was pruned); the other was reused as is.
    expect(cache.compiled.size).toBe(2);
    expect([...cache.compiled.values()].find((entry) => entry.quiz.id === "alpha-quiz")).toBe(
      cachedAlpha,
    );
    expect(cache.client?.dir).toBe(clientDir);
    expect(readFileSync(join(dir, "dist", "quizzes", "beta-quiz", "index.html"), "utf8")).toContain(
      "Markdown still works.",
    );
    expect(existsSync(join(dir, "dist", "assets", ".vite", "manifest.json"))).toBe(true);

    // A different base path needs a fresh client bundle.
    await buildSite({ cwd: dir, cache, basePath: "/other/" });
    expect(cache.client?.basePath).toBe("/other/");
    expect(existsSync(clientDir ?? "")).toBe(false);
    rmSync(cache.client?.dir ?? "", { recursive: true, force: true });
  }, 120_000);
});

describe("site fonts", () => {
  let dir: string;
  const katexFonts = join(process.cwd(), "node_modules", "katex", "dist", "fonts");

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-fonts-test-"));
    writeWorkspace(dir, "/repo/");
    mkdirSync(join(dir, "fonts"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function writeConfig(extra: object): void {
    const config = JSON.parse(readFileSync(join(dir, "quiz.config.json"), "utf8")) as object;
    writeFileSync(join(dir, "quiz.config.json"), JSON.stringify({ ...config, ...extra }));
  }

  it("copies font files, writes @font-face rules and tokens, and preloads them", async () => {
    for (const name of ["KaTeX_Main-Regular.woff2", "KaTeX_Main-Italic.woff2"]) {
      writeFileSync(join(dir, "fonts", name), readFileSync(join(katexFonts, name)));
    }
    writeFileSync(
      join(dir, "fonts", "Mono.woff"),
      readFileSync(join(katexFonts, "KaTeX_Main-Regular.woff")),
    );
    writeFileSync(join(dir, "custom.css"), ":root { --wqf-accent: red; }");
    writeConfig({
      offline: true,
      customCss: "./custom.css",
      fonts: {
        sans: {
          family: "Body Font",
          files: [
            { path: "./fonts/KaTeX_Main-Regular.woff2", weight: "100 900" },
            { path: "./fonts/KaTeX_Main-Italic.woff2", style: "italic" },
          ],
        },
        heading: { family: "Atkinson Hyperlegible" },
        mono: {
          family: "Code Font",
          files: [{ path: "./fonts/Mono.woff", unicodeRange: "U+0000-00FF" }],
        },
      },
    });
    const result = await buildSite({ cwd: dir });
    expect(result.diagnostics).toEqual([]);

    const fontFiles = readdirSync(join(dir, "dist", "assets", "fonts")).sort();
    expect(fontFiles).toHaveLength(3);
    expect(fontFiles.every((name) => /-[0-9a-f]{8}\.woff2?$/.test(name))).toBe(true);
    const regular = fontFiles.find((name) => name.startsWith("KaTeX_Main-Regular-"))!;

    const stylesheet = readdirSync(join(dir, "dist", "assets")).find((name) =>
      name.startsWith("wqf-fonts-"),
    )!;
    const css = readFileSync(join(dir, "dist", "assets", stylesheet), "utf8");
    expect(css).toContain(`src: url("fonts/${regular}") format("woff2");`);
    expect(css).toContain("font-weight: 100 900;");
    expect(css).toContain("font-style: italic;");
    expect(css).toContain("font-display: swap;");
    expect(css).toContain('format("woff");');
    expect(css).toContain("unicode-range: U+0000-00FF;");
    expect(css).toContain('--wqf-font-sans: "Body Font", system-ui, -apple-system, sans-serif;');
    expect(css).toContain('--wqf-font-heading: "Atkinson Hyperlegible", var(--wqf-font-sans);');
    expect(css).toContain('--wqf-font-mono: "Code Font", ui-monospace');
    expect(css).toMatch(/@layer wqf-overrides \{\s*:root \{/);

    for (const page of ["index.html", join("quizzes", "alpha-quiz", "index.html")]) {
      const html = readFileSync(join(dir, "dist", page), "utf8");
      // Only the first sans file: the mono file has a unicode-range, the heading has none.
      expect(html.match(/rel="preload"/g)).toHaveLength(1);
      expect(html).toContain(
        `<link rel="preload" href="/repo/assets/fonts/${regular}" as="font" type="font/woff2" crossorigin />`,
      );
      // The fonts stylesheet comes before customCss, so custom CSS can override the tokens.
      const fontsAt = html.indexOf(stylesheet);
      const customAt = html.indexOf("wqf-custom-");
      expect(fontsAt).toBeGreaterThan(0);
      expect(customAt).toBeGreaterThan(fontsAt);
    }

    const worker = readFileSync(join(dir, "dist", "sw.js"), "utf8");
    expect(worker).toContain(`/repo/assets/fonts/${regular}`);
  }, 120_000);

  it("writes only tokens for installed fonts and nothing without fonts", async () => {
    writeConfig({ theme: "minimal", fonts: { heading: { family: "Georgia" } } });
    expect((await buildSite({ cwd: dir })).ok).toBe(true);
    expect(existsSync(join(dir, "dist", "assets", "fonts"))).toBe(false);
    const stylesheet = readdirSync(join(dir, "dist", "assets")).find((name) =>
      name.startsWith("wqf-fonts-"),
    )!;
    const css = readFileSync(join(dir, "dist", "assets", stylesheet), "utf8");
    expect(css).not.toContain("@font-face");
    expect(css).toContain('--wqf-font-heading: "Georgia", var(--wqf-font-sans);');
    expect(readFileSync(join(dir, "dist", "index.html"), "utf8")).not.toContain('rel="preload"');

    writeConfig({ theme: "classic", fonts: {} });
    expect((await buildSite({ cwd: dir })).ok).toBe(true);
    expect(
      readdirSync(join(dir, "dist", "assets")).some((name) => name.startsWith("wqf-fonts-")),
    ).toBe(false);
  }, 120_000);

  it("ships the theme fonts only for default/vibrant pages and only the roles fonts leaves", async () => {
    const themeFonts = (): { files: string[]; css: string } => {
      const assets = join(dir, "dist", "assets");
      const stylesheet = readdirSync(assets).find((name) => name.startsWith("wqf-fonts-"));
      return {
        files: existsSync(join(assets, "fonts")) ? readdirSync(join(assets, "fonts")).sort() : [],
        css: stylesheet === undefined ? "" : readFileSync(join(assets, stylesheet), "utf8"),
      };
    };

    writeConfig({});
    expect((await buildSite({ cwd: dir })).ok).toBe(true);
    let built = themeFonts();
    expect(built.files.map((name) => name.replace(/-[0-9a-f]{8}\.woff2$/, ""))).toEqual([
      "google-sans-flex-latin-ext-wght-normal",
      "google-sans-flex-latin-wght-normal",
      "roboto-flex-latin-ext-wght-normal",
      "roboto-flex-latin-wght-normal",
    ]);
    expect(built.css).toContain('font-family: "Google Sans Flex Variable";');
    expect(built.css).toContain("unicode-range: U+0000-00FF");
    // The theme's tokens already name the families; no token overrides are written.
    expect(built.css).not.toContain("@layer");

    writeConfig({ fonts: { sans: { family: "Georgia" } } });
    expect((await buildSite({ cwd: dir })).ok).toBe(true);
    built = themeFonts();
    expect(built.files.every((name) => name.startsWith("google-sans-flex-"))).toBe(true);
    expect(built.css).toContain('--wqf-font-sans: "Georgia"');

    // A minimal site still needs them when one quiz switches to the vibrant theme.
    writeConfig({ theme: "minimal", fonts: {} });
    writeFileSync(
      join(dir, "quizzes", "alpha.json"),
      JSON.stringify({ ...alphaQuiz, settings: { theme: "vibrant" } }),
    );
    expect((await buildSite({ cwd: dir })).ok).toBe(true);
    expect(themeFonts().files).toHaveLength(4);
  }, 120_000);

  it("fails on missing, misnamed, or non-font files", async () => {
    writeFileSync(join(dir, "fonts", "Body.ttf"), "ttf");
    writeFileSync(join(dir, "fonts", "Fake.woff2"), "not a font");
    writeConfig({
      fonts: {
        sans: {
          family: "Body",
          files: [
            { path: "./fonts/Missing.woff2" },
            { path: "./fonts/Body.ttf" },
            { path: "./fonts/Fake.woff2" },
          ],
        },
      },
    });
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      "E_FONT_NOT_FOUND",
      "E_FONT_TYPE",
      "E_FONT_TYPE",
    ]);
    expect(result.diagnostics[2]?.message).toContain("is not a WOFF2 font");
  });
});

describe("external resources", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-external-test-"));
    writeWorkspace(dir, "/repo/");
    writeFileSync(
      join(dir, "quizzes", "alpha.json"),
      JSON.stringify({
        ...alphaQuiz,
        questions: [
          {
            ...alphaQuiz.questions[0],
            prompt: "Pick one.\n\n![remote](https://img.example.com/a.png)",
          },
        ],
      }),
    );
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function writeConfig(extra: object): void {
    const config = JSON.parse(readFileSync(join(dir, "quiz.config.json"), "utf8")) as object;
    writeFileSync(join(dir, "quiz.config.json"), JSON.stringify({ ...config, ...extra }));
  }

  it("fails on remote media and stylesheet imports by default", async () => {
    writeFileSync(
      join(dir, "custom.css"),
      ":root {}\n@import url(https://css.example.com/x.css);\n",
    );
    writeConfig({ customCss: "./custom.css" });
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(false);
    expect(existsSync(join(dir, "dist"))).toBe(false);
    const errors = result.diagnostics.filter(
      (diagnostic) => diagnostic.code === "E_EXTERNAL_RESOURCE",
    );
    expect(errors.map(({ file, line }) => ({ file, line }))).toEqual([
      { file: join("quizzes", "alpha.json"), line: undefined },
      { file: "custom.css", line: 2 },
    ]);
    expect(errors[0]?.message).toContain('"externalResources": ["https://img.example.com"]');
  }, 120_000);

  it("builds when the origins are allowed, and warns that offline will miss them", async () => {
    writeConfig({
      offline: true,
      externalResources: ["https://img.example.com", "https://fonts.example.com"],
      fonts: {
        sans: {
          family: "Remote Sans",
          stylesheet: "https://fonts.example.com/css?family=Remote+Sans",
        },
      },
    });
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(["W_EXTERNAL_OFFLINE"]);

    const page = readFileSync(join(dir, "dist", "quizzes", "alpha-quiz", "index.html"), "utf8");
    expect(page).toContain('referrerpolicy=\\"no-referrer\\"');
    const remoteLink = page.indexOf(
      '<link rel="stylesheet" href="https://fonts.example.com/css?family=Remote+Sans" />',
    );
    expect(remoteLink).toBeGreaterThan(0);
    // The remote @font-face rules load before the token that uses the family.
    expect(page.indexOf("wqf-fonts-")).toBeGreaterThan(remoteLink);
  }, 120_000);

  it("blocks a font stylesheet whose origin is not listed", async () => {
    writeConfig({
      externalResources: ["https://img.example.com"],
      fonts: { sans: { family: "Remote Sans", stylesheet: "https://fonts.example.com/css" } },
    });
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: "E_EXTERNAL_RESOURCE",
        file: "quiz.config.json",
        path: "fonts",
      }),
    ]);
  }, 120_000);

  it("allows everything with allowExternalResources (--allow-external-resources)", async () => {
    const result = await buildSite({ cwd: dir, allowExternalResources: true });
    expect(result.ok).toBe(true);
    expect(result.diagnostics).toEqual([]);
  }, 120_000);
});

describe("offline service worker", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-offline-test-"));
    writeWorkspace(dir, "/repo/");
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("writes sw.js precaching every page and asset when offline is on", async () => {
    const config = JSON.parse(readFileSync(join(dir, "quiz.config.json"), "utf8")) as object;
    writeFileSync(join(dir, "quiz.config.json"), JSON.stringify({ ...config, offline: true }));
    const result = await buildSite({ cwd: dir });
    expect(result.ok).toBe(true);

    const worker = readFileSync(join(dir, "dist", "sw.js"), "utf8");
    const precache = JSON.parse(
      /const PRECACHE = (\[[\s\S]*?\]);/.exec(worker)?.[1] ?? "[]",
    ) as string[];
    expect(precache).toContain("/repo/index.html");
    expect(precache).toContain("/repo/quizzes/alpha-quiz/index.html");
    expect(precache).toContain("/repo/data/catalog.json");
    expect(precache.some((url) => /^\/repo\/assets\/quiz-.*\.js$/.test(url))).toBe(true);
    expect(precache.some((url) => url.startsWith("/repo/assets/media/"))).toBe(true);
    expect(precache.some((url) => url.includes(".vite") || url.endsWith("sw.js"))).toBe(false);
    expect(worker).toContain('"wqf-/repo/-');

    const page = readFileSync(join(dir, "dist", "quizzes", "alpha-quiz", "index.html"), "utf8");
    expect(page).toContain('"serviceWorker":"/repo/sw.js"');

    // The version changes with the content, so browsers pick up a new deploy.
    const version = /const CACHE = "([^"]+)"/.exec(worker)?.[1];
    writeFileSync(
      join(dir, "quizzes", "alpha.json"),
      JSON.stringify({ ...alphaQuiz, title: "Alpha Quiz 2" }),
    );
    await buildSite({ cwd: dir });
    const next = readFileSync(join(dir, "dist", "sw.js"), "utf8");
    expect(/const CACHE = "([^"]+)"/.exec(next)?.[1]).not.toBe(version);
  }, 120_000);

  it("writes no worker by default and tells pages to remove an old one", async () => {
    expect((await buildSite({ cwd: dir })).ok).toBe(true);
    expect(existsSync(join(dir, "dist", "sw.js"))).toBe(false);
    const page = readFileSync(join(dir, "dist", "index.html"), "utf8");
    expect(page).toContain('"serviceWorker":false');
  }, 120_000);
});

describe("site locale", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-locale-test-"));
    writeWorkspace(dir, "/repo/");
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("embeds the bundled translation and sets the page direction", async () => {
    const config = JSON.parse(readFileSync(join(dir, "quiz.config.json"), "utf8")) as object;
    writeFileSync(
      join(dir, "quiz.config.json"),
      JSON.stringify({ ...config, locale: "ar", messages: { "intro.start": "ابدأ" } }),
    );
    expect((await buildSite({ cwd: dir })).ok).toBe(true);
    const page = readFileSync(join(dir, "dist", "quizzes", "alpha-quiz", "index.html"), "utf8");
    expect(page).toContain('<html lang="ar" dir="rtl"');
    expect(page).toContain("الانتقال إلى المحتوى"); // skip link, rendered at build time
    const ui = JSON.parse(
      /<script type="application\/json" id="wqf-ui-data">(.*?)<\/script>/.exec(page)?.[1] ?? "{}",
    ) as { messages: Record<string, string> };
    expect(ui.messages["quiz.check"]).toBe("تحقق من الإجابة");
    expect(ui.messages["intro.start"]).toBe("ابدأ");
  }, 120_000);
});
