import { describe, expect, it } from "vitest";
import { DEFAULT_SITE_CONFIG, parseSiteConfig, SiteConfigSchema } from "../../src/schema/config";

describe("SiteConfigSchema", () => {
  it("applies defaults when quiz.config.json omits every field", () => {
    expect(parseSiteConfig({})).toEqual({
      title: "Web Quiz Framework",
      description: "",
      quizzesDir: "./quizzes",
      outDir: "./dist",
      basePath: "/",
      theme: "default",
      colorScheme: "auto",
      alternates: [],
      footerLink: true,
      footerLinks: [],
      locale: "en",
      messages: {},
      includeSources: false,
      catalogProgress: "completed",
      catalogFilters: [],
      offline: false,
      externalResources: false,
      fonts: {},
    });
  });

  it("validates catalogProgress", () => {
    const accepts = (value: object): boolean => SiteConfigSchema.safeParse(value).success;
    expect(accepts({ catalogProgress: "completed" })).toBe(true);
    expect(accepts({ catalogProgress: "passed" })).toBe(true);
    expect(accepts({ catalogProgress: false })).toBe(true);
    expect(accepts({ catalogProgress: true })).toBe(false);
    expect(accepts({ catalogProgress: "started" })).toBe(false);
  });

  it("validates externalResources and font stylesheets", () => {
    const accepts = (value: object): boolean => SiteConfigSchema.safeParse(value).success;
    expect(accepts({ externalResources: true })).toBe(true);
    expect(
      accepts({ externalResources: ["https://images.example.com", "http://localhost:8080/"] }),
    ).toBe(true);
    expect(accepts({ externalResources: [] })).toBe(false);
    expect(accepts({ externalResources: ["https://images.example.com/path"] })).toBe(false);
    expect(accepts({ externalResources: ["images.example.com"] })).toBe(false);
    expect(accepts({ externalResources: ["ftp://files.example.com"] })).toBe(false);
    expect(accepts({ externalResources: "all" })).toBe(false);

    const stylesheet = "https://fonts.googleapis.com/css2?family=Inter&display=swap";
    expect(accepts({ fonts: { sans: { family: "Inter", stylesheet } } })).toBe(true);
    expect(
      accepts({
        fonts: { sans: { family: "Inter", stylesheet: "http://fonts.example.com/a.css" } },
      }),
    ).toBe(false);
    expect(accepts({ fonts: { sans: { family: "Inter", stylesheet: "./fonts.css" } } })).toBe(
      false,
    );
  });

  it("validates fonts", () => {
    const config = parseSiteConfig({
      fonts: {
        sans: {
          family: "Inter Variable",
          files: [
            { path: "./fonts/Inter.woff2", weight: "100 900" },
            { path: "./fonts/Inter-Italic.woff2", weight: 400, style: "italic" },
          ],
        },
        heading: { family: "Atkinson Hyperlegible" },
        mono: {
          family: "JetBrains_Mono",
          files: [{ path: "./fonts/mono-ar.woff2", unicodeRange: "U+0600-06FF, u+0750-077F" }],
        },
      },
    });
    expect(config.fonts.heading).toEqual({ family: "Atkinson Hyperlegible", files: [] });
    expect(config.fonts.sans?.files[0]?.style).toBe("normal");

    const rejects = (fonts: unknown): boolean => !SiteConfigSchema.safeParse({ fonts }).success;
    // Family names end up in CSS, so quotes, semicolons, and braces are refused.
    expect(rejects({ sans: { family: 'Inter"; } body { x: "' } })).toBe(true);
    expect(rejects({ sans: { family: "Inter, serif" } })).toBe(true);
    expect(rejects({ sans: { family: "" } })).toBe(true);
    expect(
      rejects({ sans: { family: "Inter", files: [{ path: "a.woff2", weight: "bold" }] } }),
    ).toBe(true);
    expect(rejects({ sans: { family: "Inter", files: [{ path: "a.woff2", weight: 1001 }] } })).toBe(
      true,
    );
    expect(
      rejects({
        sans: { family: "Inter", files: [{ path: "a.woff2", unicodeRange: "U+00-FF; x" }] },
      }),
    ).toBe(true);
    expect(rejects({ serif: { family: "Lora" } })).toBe(true);
    expect(rejects({ sans: { family: "Inter", url: "https://fonts.example/inter.css" } })).toBe(
      true,
    );
  });

  it("accepts a fully specified configuration", () => {
    const config = SiteConfigSchema.parse({
      title: "Engineering Assessments",
      description: "Internal quizzes",
      quizzesDir: "./content/quizzes",
      outDir: "./public",
      basePath: "/quizzes/",
      theme: "vibrant",
      colorScheme: "dark",
      customCss: "./styles/brand.css",
      favicon: "./favicon.svg",
      logo: "./logo.svg",
      footerLinks: [{ label: "Docs", href: "https://example.com/docs" }],
      analyticsSnippet: "<script>window.analytics = true;</script>",
      locale: "de",
      messages: { "catalog.search": "Suche" },
    });

    expect(config.title).toBe("Engineering Assessments");
    expect(config.theme).toBe("vibrant");
    expect(config.colorScheme).toBe("dark");
    expect(config.customCss).toBe("./styles/brand.css");
    expect(config.favicon).toBe("./favicon.svg");
    expect(config.logo).toBe("./logo.svg");
    expect(config.footerLinks).toEqual([{ label: "Docs", href: "https://example.com/docs" }]);
    expect(config.analyticsSnippet).toContain("analytics");
    expect(config.locale).toBe("de");
    expect(config.messages["catalog.search"]).toBe("Suche");
  });

  it("exposes the same defaults through DEFAULT_SITE_CONFIG", () => {
    expect(DEFAULT_SITE_CONFIG).toEqual(parseSiteConfig({}));
  });

  it("rejects an empty title", () => {
    expect(() => parseSiteConfig({ title: "" })).toThrow();
  });

  it("rejects an unknown theme", () => {
    expect(() => parseSiteConfig({ theme: "neon" })).toThrow();
  });

  it("accepts the classic theme preset", () => {
    expect(parseSiteConfig({ theme: "classic" }).theme).toBe("classic");
  });

  it("accepts and validates themeSeed hex colors", () => {
    expect(parseSiteConfig({ themeSeed: "#6750A4" }).themeSeed).toBe("#6750A4");
    expect(() => parseSiteConfig({ themeSeed: "#fff" })).toThrow();
    expect(() => parseSiteConfig({ themeSeed: "blue" })).toThrow();
  });

  it("accepts URL paths as basePath", () => {
    for (const basePath of [
      "",
      "/",
      "repo",
      "/repo",
      "/repo/",
      "/web-quiz-framework/ar/",
      "/v1.2/~me/",
    ]) {
      expect(parseSiteConfig({ basePath }).basePath).toBe(basePath);
    }
  });

  it("rejects a basePath that is not a plain URL path", () => {
    for (const basePath of [
      "https://example.com/quizzes/",
      "//cdn.example.com/",
      "/a//b/",
      "/../up/",
      "/./",
      "/a b/",
      "/quizzes?x=1",
      "/quizzes#top",
      "\\quizzes",
      "/ä/",
    ]) {
      const result = SiteConfigSchema.safeParse({ basePath });
      expect(result.success, basePath).toBe(false);
      expect(result.error?.issues[0]?.message).toContain("URL path");
    }
  });

  it("accepts language tags as locale", () => {
    for (const locale of ["en", "ar", "id", "pt-BR", "zh-Hant", "sr-Latn-RS", "en-u-ca-gregory"]) {
      expect(parseSiteConfig({ locale }).locale).toBe(locale);
    }
  });

  it("rejects a locale that is not a language tag", () => {
    // Words, underscores, and tags Intl refuses (which would break number formatting).
    for (const locale of [
      "",
      "English",
      "en_US",
      "e",
      "en-",
      "fr rtl",
      "en-a",
      "de-1",
      "en-US-US",
    ]) {
      const result = SiteConfigSchema.safeParse({ locale });
      expect(result.success, locale).toBe(false);
      expect(result.error?.issues[0]?.message).toContain("language tag");
    }
  });

  it("rejects an unknown color scheme", () => {
    expect(() => parseSiteConfig({ colorScheme: "sepia" })).toThrow();
  });

  it("validates catalogFilters", () => {
    expect(
      parseSiteConfig({
        catalogFilters: [{ key: "grade", label: "Grade", values: [6, "7", 8] }],
      }).catalogFilters,
    ).toEqual([{ key: "grade", label: "Grade", values: ["6", "7", "8"] }]);
    expect(
      parseSiteConfig({ catalogFilters: [{ key: "level", label: "Level" }] }).catalogFilters,
    ).toHaveLength(1);
    // Built-in names, bad keys, repeated keys or values, and unknown fields.
    for (const catalogFilters of [
      [{ key: "tag", label: "Tag" }],
      [{ key: "Grade", label: "Grade" }],
      [{ key: "grade", label: "" }],
      [{ key: "grade", label: "Grade", values: [] }],
      [{ key: "grade", label: "Grade", values: ["7", 7] }],
      [
        { key: "grade", label: "Grade" },
        { key: "grade", label: "Year" },
      ],
      [{ key: "grade", label: "Grade", multiple: true }],
    ]) {
      expect(() => parseSiteConfig({ catalogFilters }), JSON.stringify(catalogFilters)).toThrow();
    }
  });
});
