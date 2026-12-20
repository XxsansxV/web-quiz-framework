import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SiteConfig } from "../schema";
import { normalizeBasePath } from "./paths";

/** What the templates need to describe one page to search engines and link previews. */
export interface PageSeo {
  /** Absolute canonical URL. */
  canonical: string;
  /** One entry per language version, this page included. */
  alternates: { hreflang: string; href: string }[];
  /** Absolute URL of the link-preview image. */
  image?: string;
  /** schema.org structured data, written as JSON-LD. */
  jsonLd: Record<string, unknown>;
}

/** A site-relative page: `""` is the catalog, `quizzes/<slug>/` a quiz. */
export interface SeoPage {
  path: string;
  title: string;
  description: string;
  /** `quiz` pages get `Quiz` structured data, the catalog `WebSite`. */
  kind: "catalog" | "quiz";
  /** Per-page override of `SeoOptions.imageHref` (a quiz's own social image) */
  imageHref?: string;
}

export interface SeoOptions {
  /** The site config's `siteUrl`. */
  siteUrl: string;
  basePath: string;
  site: Pick<SiteConfig, "title" | "locale" | "alternates">;
  /** The hashed URL path of the social image, when the site has one. */
  imageHref?: string;
}

function origin(siteUrl: string): string {
  return siteUrl.replace(/\/$/, "");
}

/** The base URL of each language version (this site first), ending in `/`. */
function versions(options: SeoOptions): { hreflang: string; base: string }[] {
  const own = `${origin(options.siteUrl)}${normalizeBasePath(options.basePath)}`;
  return [
    { hreflang: options.site.locale, base: own },
    ...options.site.alternates.map((alternate) => {
      const base = new URL(alternate.href, own).href;
      return { hreflang: alternate.locale, base: base.endsWith("/") ? base : `${base}/` };
    }),
  ];
}

/** Canonical URL, `hreflang` links, preview image, and structured data for one page. */
export function pageSeo(options: SeoOptions, page: SeoPage): PageSeo {
  const [own, ...others] = versions(options);
  const canonical = `${own?.base ?? ""}${page.path}`;
  const alternates =
    others.length === 0
      ? []
      : versions(options).map((version) => ({
          hreflang: version.hreflang,
          href: `${version.base}${page.path}`,
        }));
  const common = {
    "@context": "https://schema.org",
    name: page.title,
    url: canonical,
    inLanguage: options.site.locale,
    ...(page.description === "" ? {} : { description: page.description }),
  };
  const imageHref = page.imageHref ?? options.imageHref;
  return {
    canonical,
    alternates,
    ...(imageHref === undefined ? {} : { image: `${origin(options.siteUrl)}${imageHref}` }),
    jsonLd:
      page.kind === "catalog"
        ? { ...common, "@type": "WebSite" }
        : {
            ...common,
            "@type": "Quiz",
            isPartOf: {
              "@type": "WebSite",
              name: options.site.title,
              url: own?.base ?? "",
            },
          },
  };
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * `sitemap.xml` listing the catalog and every quiz in every language version,
 * each with its `hreflang` alternates (sitemaps.org plus the xhtml extension).
 */
export function renderSitemap(options: SeoOptions, pagePaths: readonly string[]): string {
  const all = versions(options);
  const entries = pagePaths.flatMap((path) =>
    all.map((version) => {
      const links =
        all.length === 1
          ? ""
          : all
              .map(
                (other) =>
                  `\n    <xhtml:link rel="alternate" hreflang="${xmlEscape(other.hreflang)}" href="${xmlEscape(`${other.base}${path}`)}" />`,
              )
              .join("");
      return `  <url>\n    <loc>${xmlEscape(`${version.base}${path}`)}</loc>${links}\n  </url>`;
    }),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join("\n")}
</urlset>
`;
}

/**
 * Writes `sitemap.xml`, and `robots.txt` pointing at it. Crawlers only read
 * `robots.txt` at the root of a host, so it is written only for a site served
 * from `/`.
 */
export function writeSeoFiles(
  outDir: string,
  options: SeoOptions,
  pagePaths: readonly string[],
): void {
  writeFileSync(join(outDir, "sitemap.xml"), renderSitemap(options, pagePaths), "utf8");
  if (normalizeBasePath(options.basePath) === "/") {
    writeFileSync(
      join(outDir, "robots.txt"),
      `User-agent: *\nAllow: /\n\nSitemap: ${origin(options.siteUrl)}/sitemap.xml\n`,
      "utf8",
    );
  }
}
