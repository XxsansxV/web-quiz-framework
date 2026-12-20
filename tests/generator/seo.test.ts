import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildSite } from "../../src/generator";
import { pageSeo, renderSitemap, type SeoOptions } from "../../src/generator/seo";
import { SiteConfigSchema } from "../../src/schema";

const options: SeoOptions = {
  siteUrl: "https://example.com",
  basePath: "/repo/",
  site: {
    title: "Site",
    locale: "en",
    alternates: [{ locale: "fr", href: "./fr/" }],
  },
};

describe("seo config fields", () => {
  it("accepts an origin, relative alternates, and a social image", () => {
    const config = SiteConfigSchema.parse({
      siteUrl: "https://example.com",
      socialImage: "./card.png",
      alternates: [{ locale: "fr", href: "../fr/" }],
    });
    expect(config.alternates).toHaveLength(1);
  });

  it.each([
    { siteUrl: "https://example.com/repo/" },
    { siteUrl: "example.com" },
    { alternates: [{ locale: "fr", href: "https://other.example/" }] },
    { alternates: [{ locale: "fr", href: "//other.example/" }] },
    { alternates: [{ locale: "not a tag", href: "./fr/" }] },
  ])("rejects %j", (input) => {
    expect(SiteConfigSchema.safeParse(input).success).toBe(false);
  });
});

describe("pageSeo", () => {
  it("builds canonical and hreflang URLs from the site URL, base path, and alternates", () => {
    const seo = pageSeo(options, {
      path: "quizzes/a/",
      title: "A",
      description: "d",
      kind: "quiz",
    });
    expect(seo.canonical).toBe("https://example.com/repo/quizzes/a/");
    expect(seo.alternates).toEqual([
      { hreflang: "en", href: "https://example.com/repo/quizzes/a/" },
      { hreflang: "fr", href: "https://example.com/repo/fr/quizzes/a/" },
    ]);
    expect(seo.jsonLd["@type"]).toBe("Quiz");
  });

  it("omits hreflang for a single-language site and adds the image", () => {
    const seo = pageSeo(
      { ...options, site: { ...options.site, alternates: [] }, imageHref: "/repo/assets/s.png" },
      { path: "", title: "Site", description: "", kind: "catalog" },
    );
    expect(seo.alternates).toEqual([]);
    expect(seo.image).toBe("https://example.com/repo/assets/s.png");
    expect(seo.jsonLd["@type"]).toBe("WebSite");
    expect(seo.jsonLd).not.toHaveProperty("description");
  });

  it("prefers a page image over the site image", () => {
    const seo = pageSeo(
      { ...options, imageHref: "/repo/assets/site.png" },
      {
        path: "quizzes/a/",
        title: "A",
        description: "d",
        kind: "quiz",
        imageHref: "/repo/assets/quiz.png",
      },
    );
    expect(seo.image).toBe("https://example.com/repo/assets/quiz.png");
  });

  it("falls back to site image and omits the image when neither is set", () => {
    const page = { path: "quizzes/a/", title: "A", description: "d", kind: "quiz" } as const;
    expect(pageSeo({ ...options, imageHref: "/repo/assets/site.png" }, page).image).toBe(
      "https://example.com/repo/assets/site.png",
    );
    expect(pageSeo(options, page)).not.toHaveProperty("image");
  });
});

describe("renderSitemap", () => {
  it("lists every language version with its alternates", () => {
    const xml = renderSitemap(options, ["", "quizzes/a/"]);
    expect(xml.match(/<url>/g)).toHaveLength(4);
    expect(xml).toContain("<loc>https://example.com/repo/fr/quizzes/a/</loc>");
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="fr" href="https://example.com/repo/fr/" />',
    );
  });
});

describe("buildSite with siteUrl", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-seo-"));
    mkdirSync(join(dir, "quizzes"));
    writeFileSync(
      join(dir, "quizzes", "a.md"),
      [
        "---",
        'schemaVersion: "1.0"',
        "id: a-quiz",
        "title: A </script> Quiz",
        "---",
        "",
        "## True or false {#q1 type=true-false answer=true}",
        "",
        "Yes.",
      ].join("\n"),
    );
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("uses a quiz's own social image only on that quiz's page", async () => {
    // a-quiz (from beforeEach) gets its own image; b-quiz sets none.
    writeFileSync(join(dir, "quizzes", "card.png"), "quiz-image-bytes");
    writeFileSync(join(dir, "site.png"), "site-image-bytes");
    writeFileSync(
      join(dir, "quizzes", "a.md"),
      [
        "---",
        'schemaVersion: "1.0"',
        "id: a-quiz",
        "title: A",
        "socialImage: ./card.png",
        "---",
        "",
        "## True or false {#q1 type=true-false answer=true}",
        "",
        "yes",
      ].join("\n"),
    );
    writeFileSync(
      join(dir, "quizzes", "b.md"),
      [
        "---",
        'schemaVersion: "1.0"',
        "id: b-quiz",
        "title: B",
        "---",
        "",
        "## True or false {#q1 type=true-false answer=true}",
        "",
        "yes",
      ].join("\n"),
    );
    writeFileSync(
      join(dir, "quiz.config.json"),
      JSON.stringify({ siteUrl: "https://example.com", socialImage: "./site.png" }),
    );

    expect((await buildSite({ cwd: dir })).ok).toBe(true);
    const dist = join(dir, "dist");
    const ogImage = (html: string): string | undefined =>
      html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    const quizOg = ogImage(readFileSync(join(dist, "quizzes", "a-quiz", "index.html"), "utf8"));
    const fallbackOg = ogImage(readFileSync(join(dist, "quizzes", "b-quiz", "index.html"), "utf8"));
    const catalogOg = ogImage(readFileSync(join(dist, "index.html"), "utf8"));

    expect(quizOg).toMatch(/^https:\/\/example\.com\/assets\/social-[0-9a-f]{8}\.png$/);
    expect(quizOg).not.toBe(catalogOg); // override: distinct from the site image
    expect(fallbackOg).toBe(catalogOg); // no quiz image: site image
    if (quizOg === undefined) {
      throw new Error("expected an og:image URL");
    }
    expect(readFileSync(join(dist, "assets", basename(quizOg)), "utf8")).toBe("quiz-image-bytes");
  });

  it("writes canonical tags, JSON-LD, sitemap.xml, and robots.txt at the root", async () => {
    writeFileSync(
      join(dir, "quiz.config.json"),
      JSON.stringify({ title: "Site", siteUrl: "https://example.com" }),
    );
    expect((await buildSite({ cwd: dir })).ok).toBe(true);
    const dist = join(dir, "dist");
    const page = readFileSync(join(dist, "quizzes", "a-quiz", "index.html"), "utf8");
    expect(page).toContain('<link rel="canonical" href="https://example.com/quizzes/a-quiz/" />');
    expect(page).toContain('<script type="application/ld+json">');
    // The JSON-LD can't close its own script element.
    expect(page.match(/<\/script>/g)?.length).toBe(page.match(/<script\b/g)?.length);
    expect(readFileSync(join(dist, "sitemap.xml"), "utf8")).toContain(
      "<loc>https://example.com/quizzes/a-quiz/</loc>",
    );
    expect(readFileSync(join(dist, "robots.txt"), "utf8")).toContain(
      "Sitemap: https://example.com/sitemap.xml",
    );
  });

  it("skips robots.txt under a base path and emits nothing without siteUrl", async () => {
    writeFileSync(
      join(dir, "quiz.config.json"),
      JSON.stringify({ siteUrl: "https://example.com", basePath: "/repo/" }),
    );
    await buildSite({ cwd: dir });
    expect(existsSync(join(dir, "dist", "sitemap.xml"))).toBe(true);
    expect(existsSync(join(dir, "dist", "robots.txt"))).toBe(false);

    writeFileSync(join(dir, "quiz.config.json"), JSON.stringify({}));
    await buildSite({ cwd: dir });
    expect(existsSync(join(dir, "dist", "sitemap.xml"))).toBe(false);
    expect(readFileSync(join(dir, "dist", "index.html"), "utf8")).not.toContain("canonical");
  });
});
