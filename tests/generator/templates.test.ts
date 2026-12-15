import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { embedJson, escapeHtml, renderCatalogPage } from "../../src/generator";
import { wqfSanitizeSchema } from "../../src/content";
import { SiteConfigSchema } from "../../src/schema";
import { resolveMessages } from "../../src/generator/locales";

describe("embedJson", () => {
  it("escapes script-breaking characters", () => {
    const embedded = embedJson({ title: "</script><script>alert(1)</script>" });
    expect(embedded).not.toContain("</script>");
    expect(embedded).not.toContain("<script>");
    expect(embedded).toContain("\\u003c");
  });

  it("round-trips as JSON", () => {
    const value = { a: "<b>&", "line\u2028sep": true };
    expect(JSON.parse(embedJson(value))).toEqual(value);
  });
});

describe("escapeHtml", () => {
  it("escapes element and attribute metacharacters", () => {
    expect(escapeHtml('<a href="x">&\'</a>')).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;",
    );
  });
});

describe("sanitize schema", () => {
  it("keeps media tag names in the allowlist", () => {
    for (const tag of ["img", "audio", "video", "source", "figure", "math"]) {
      expect(wqfSanitizeSchema.tagNames).toContain(tag);
    }
  });
});

describe("footer", () => {
  const renderFooter = (config: Record<string, unknown>): string =>
    renderCatalogPage({
      site: SiteConfigSchema.parse(config),
      data: { title: "Site", description: "", quizzes: [] },
      assets: { scripts: [], stylesheets: [] },
      faviconHref: "data:,",
    });

  it("attributes the framework and links the repository by default", () => {
    const html = renderFooter({});
    expect(html).toContain("Built with");
    expect(html).toContain('href="https://github.com/XxsansxV/web-quiz-framework"');
  });

  it("shows the version of the package actually in use", () => {
    const version = (
      JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
        version: string;
      }
    ).version;
    expect(renderFooter({})).toContain(`web-quiz-framework</a> ${version}`);
  });

  it("can disable the attribution link", () => {
    const html = renderFooter({ footerLink: false });
    expect(html).toContain("Built with web-quiz-framework");
    expect(html).not.toContain("https://github.com/XxsansxV/web-quiz-framework");
  });

  it("translates the attribution and the links' label", () => {
    const html = renderFooter({
      locale: "fr",
      messages: resolveMessages("fr", {}),
      footerLinks: [{ label: "Docs", href: "./docs/" }],
    });
    expect(html).toMatch(
      /Créé avec <a href="https:\/\/github\.com\/XxsansxV\/web-quiz-framework">web-quiz-framework<\/a> \d+\.\d+\.\d+/,
    );
    expect(html).toContain('aria-label="Pied de page"');
    expect(html).not.toContain("Built with");
  });

  it("accepts custom footer text and icon links", () => {
    const html = renderFooter({
      footerText: "Made by Example Team",
      footerLinks: [{ label: "GitHub", href: "https://example.com", icon: "github" }],
    });
    expect(html).toContain("Made by Example Team");
    expect(html).not.toContain("Built with");
    expect(html).toContain('class="wqf-footer__link"');
    expect(html).toContain("<svg");
  });

  it("resolves locale links against the catalog base path on a project site", () => {
    const html = renderFooter({
      basePath: "/web-quiz-framework/ar/",
      footerLinks: [{ label: "Français", href: "../fr/index.html" }],
    });
    expect(html).toContain('href="/web-quiz-framework/fr/index.html"');
  });

  it("escapes footer text and rejects script links", () => {
    const html = renderFooter({ footerText: "<img src=x onerror=alert(1)> & co" });
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt; &amp; co");
    expect(
      SiteConfigSchema.safeParse({ footerLinks: [{ label: "x", href: "javascript:alert(1)" }] })
        .success,
    ).toBe(false);
    for (const href of ["https://a.example", "mailto:a@example.com", "./docs/", "/about"]) {
      expect(SiteConfigSchema.safeParse({ footerLinks: [{ label: "x", href }] }).success).toBe(
        true,
      );
    }
  });

  it("embeds build-time M3 seed CSS and theme-color meta when themeSeed is configured on default theme", () => {
    const html = renderFooter({ theme: "default", themeSeed: "#6750A4" });
    expect(html).toContain(
      '<style id="wqf-seed-theme">@layer wqf-theme{[data-wqf-theme="default"]',
    );
    expect(html).toContain('<meta name="theme-color" media="(prefers-color-scheme: light)"');
    expect(renderFooter({ theme: "classic", themeSeed: "#6750A4" })).not.toContain(
      "wqf-seed-theme",
    );
  });
});
