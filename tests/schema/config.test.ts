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
      footerLink: true,
      footerLinks: [],
      locale: "en",
      messages: {},
      includeSources: false,
    });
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

  it("rejects an unknown color scheme", () => {
    expect(() => parseSiteConfig({ colorScheme: "sepia" })).toThrow();
  });
});
