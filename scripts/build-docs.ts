#!/usr/bin/env tsx
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileRichText } from "../src/content";

const root = fileURLToPath(new URL("..", import.meta.url));
const docsDir = join(root, "docs");

/**
 * Usage: build-docs.ts [outDir] [--site-url <url of the docs folder>] [--sitemap <file>]
 *
 * With `--site-url` (e.g. https://user.github.io/repo/docs/) every page gets a
 * canonical URL, Open Graph tags, and JSON-LD. The page URLs are added to the
 * `--sitemap` file (the demo site's sitemap.xml) or, without it, written to
 * `<outDir>/sitemap.xml`.
 */
function parseArgs(argv: readonly string[]): {
  outDir: string;
  siteUrl: string | undefined;
  sitemap: string | undefined;
} {
  let outDir: string | undefined;
  let siteUrl: string | undefined;
  let sitemap: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === "--site-url") {
      siteUrl = argv[++i];
    } else if (arg === "--sitemap") {
      sitemap = argv[++i];
    } else if (!arg.startsWith("--") && outDir === undefined) {
      outDir = arg;
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }
  if (siteUrl !== undefined) {
    new URL(siteUrl);
    siteUrl = siteUrl.endsWith("/") ? siteUrl : `${siteUrl}/`;
  }
  return { outDir: resolve(outDir ?? join(root, "docs-site")), siteUrl, sitemap };
}

const args = parseArgs(process.argv.slice(2));
const outputDir = args.outDir;
const SITE_NAME = "web-quiz-framework";
const HOME_TITLE = "Schema-driven static quiz site generator";
const HOME_DESCRIPTION =
  "Write graded quizzes in JSON or Markdown and compile them into fast, accessible, self-contained static quiz sites with no backend.";

/** Sidebar labels (full page H1s stay as tooltips/titles). */
const NAV_LABELS: Record<string, string> = {
  "README.md": "Home",
  "docs/TUTORIAL.md": "Tutorial",
  "docs/GUIDE.md": "Guide",
  "docs/LLM.md": "LLM prompting",
  "docs/FAQ.md": "FAQ",
  "docs/SCHEMA.md": "Schema",
  "docs/ARCHITECTURE.md": "Architecture",
  "docs/DESIGN.md": "Design",
  "docs/PLAN.md": "Plan",
  "AGENTS.md": "Agents",
  "CONTRIBUTING.md": "Contributing",
  "CHANGELOG.md": "Changelog",
  "docs/UPGRADING.md": "Upgrading to 1.0",
};

interface NavGroup {
  title: string;
  files: string[];
}

/** Curated sidebar sections, in reading order. */
const NAV_GROUPS: NavGroup[] = [
  { title: "Getting started", files: ["README.md", "docs/TUTORIAL.md"] },
  { title: "Authoring", files: ["docs/GUIDE.md", "docs/LLM.md", "docs/FAQ.md", "docs/SCHEMA.md"] },
  { title: "Internals", files: ["docs/ARCHITECTURE.md", "docs/DESIGN.md"] },
  {
    title: "Project",
    files: ["CHANGELOG.md", "docs/UPGRADING.md", "docs/PLAN.md", "AGENTS.md", "CONTRIBUTING.md"],
  },
];

interface Heading {
  level: number;
  id: string;
  text: string;
}

interface Page {
  file: string;
  /** Path relative to the repository root (nav key). */
  key: string;
  output: string;
  title: string;
  label: string;
  html: string;
  headings: Heading[];
  /** Meta description: the page's first paragraph of text. */
  description: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(text: string): string {
  return stripHtml(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

/** Adds stable ids and `#` anchor links to h2–h4, returning the headings found. */
function addHeadingAnchors(html: string): { html: string; headings: Heading[] } {
  const used = new Map<string, number>();
  const headings: Heading[] = [];
  const result = html.replace(
    /<h([2-4])>([\s\S]*?)<\/h\1>/g,
    (_match, level: string, content: string) => {
      const base = slugify(content) || "section";
      const count = used.get(base) ?? 0;
      used.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count}`;
      headings.push({ level: Number(level), id, text: stripHtml(content) });
      return `<h${level} id="${id}">${content} <a class="wqf-docs-anchor" href="#${id}" aria-label="Link to this section">#</a></h${level}>`;
    },
  );
  return { html: result, headings };
}

/** The first paragraph of real text (not a logo or image row), cut to a snippet length. */
function descriptionOf(html: string): string {
  for (const match of html.matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/g)) {
    const content = match[1] as string;
    if (/<(?:img|picture|svg)\b/.test(content)) {
      continue;
    }
    const text = stripHtml(content.replace(/<\/?(?:code|a|strong|em|b|i|span|kbd)\b[^>]*>/g, ""));
    if (text.length < 40) {
      continue;
    }
    if (text.length <= 160) {
      return text;
    }
    const cut = text.slice(0, 157);
    return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
  }
  return "";
}

function titleOf(markdown: string, fallback: string): string {
  return /^#\s+(.+)$/m.exec(markdown)?.[1]?.trim() ?? fallback;
}

function outputNameFor(file: string): string {
  if (file === join(root, "README.md")) {
    return "index.html";
  }
  return `${basename(file, ".md").toLowerCase()}.html`;
}

/** Rewrites relative `.md` links to the generated pages. */
function rewriteLinks(html: string, sourceFile: string, pages: Map<string, string>): string {
  return html.replace(/href="([^"]+)"/g, (match, href: string) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(href)) {
      return match;
    }
    const [pathPart, fragment] = href.split("#");
    if (pathPart === undefined || !pathPart.endsWith(".md")) {
      return match;
    }
    const target = resolve(dirname(sourceFile), pathPart);
    const page = pages.get(target);
    return page === undefined
      ? match
      : `href="${page}${fragment === undefined ? "" : `#${fragment}`}"`;
  });
}

/**
 * Copies images that pages reference by a relative path (e.g.
 * `docs/images/catalog.png`, or a `<picture>` source) into `images/` next to
 * the pages, and points `src`/`srcset` there, since every page is written to
 * one flat folder.
 */
function copyImages(html: string, sourceFile: string): string {
  return html.replace(
    /<(img|source)([^>]*?) (src|srcset)="([^"]+)"/g,
    (match, tag: string, before: string, attribute: string, src: string) => {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(src) || /[\s,]/.test(src.trim())) {
        return match;
      }
      const source = resolve(dirname(sourceFile), decodeURI(src.split(/[?#]/)[0] ?? src));
      if (!existsSync(source)) {
        throw new Error(`${relative(root, sourceFile)}: image not found: ${src}`);
      }
      const target = `images/${basename(source)}`;
      mkdirSync(join(outputDir, "images"), { recursive: true });
      copyFileSync(source, join(outputDir, target));
      return `<${tag}${before} ${attribute}="${target}"`;
    },
  );
}

function renderNav(pages: readonly Page[], groups: readonly NavGroup[], active: string): string {
  const byKey = new Map(pages.map((page) => [page.key, page]));
  return groups
    .map((group) => {
      const items = group.files
        .map((key) => byKey.get(key))
        .filter((page): page is Page => page !== undefined);
      if (items.length === 0) {
        return "";
      }
      const links = items
        .map(
          (page) =>
            `<a class="wqf-docs-nav__link${page.output === active ? " wqf-docs-nav__link--active" : ""}" href="${page.output}"${page.output === active ? ' aria-current="page"' : ""}${page.title === page.label ? "" : ` title="${escapeHtml(page.title)}"`}>${escapeHtml(page.label)}</a>`,
        )
        .join("\n          ");
      return `<div class="wqf-docs-nav__group">
          <p class="wqf-docs-nav__group-title">${escapeHtml(group.title)}</p>
          ${links}
        </div>`;
    })
    .filter(Boolean)
    .join("\n        ");
}

function renderToc(headings: readonly Heading[]): string {
  const entries = headings.filter((heading) => heading.level <= 3);
  if (entries.length === 0) {
    return "";
  }
  return `<aside class="wqf-docs-toc" aria-label="On this page">
        <p class="wqf-docs-toc__title">On this page</p>
        ${entries
          .map(
            (heading) =>
              `<a class="wqf-docs-toc__link wqf-docs-toc__link--h${heading.level}" href="#${heading.id}">${escapeHtml(heading.text)}</a>`,
          )
          .join("\n        ")}
      </aside>`;
}

function renderPager(pages: readonly Page[], index: number): string {
  const previous = pages[index - 1];
  const next = pages[index + 1];
  if (previous === undefined && next === undefined) {
    return "";
  }
  return `<nav class="wqf-docs-pager" aria-label="Page navigation">
        ${
          previous === undefined
            ? "<span></span>"
            : `<a class="wqf-docs-pager__link wqf-docs-pager__link--prev" href="${previous.output}"><span>← Previous</span>${escapeHtml(previous.title)}</a>`
        }
        ${
          next === undefined
            ? ""
            : `<a class="wqf-docs-pager__link wqf-docs-pager__link--next" href="${next.output}"><span>Next →</span>${escapeHtml(next.title)}</a>`
        }
      </nav>`;
}

function pageTitle(page: Page): string {
  return page.output === "index.html"
    ? `${SITE_NAME} · ${HOME_TITLE}`
    : `${page.title} · ${SITE_NAME}`;
}

function pageDescription(page: Page): string {
  return page.output === "index.html" ? HOME_DESCRIPTION : page.description;
}

/** Description, canonical, Open Graph, Twitter, and JSON-LD tags for a docs page. */
function renderSeoHead(page: Page): string {
  const description = pageDescription(page);
  const tags: string[] = [];
  if (description !== "") {
    tags.push(`<meta name="description" content="${escapeHtml(description)}" />`);
  }
  if (args.siteUrl !== undefined) {
    const url = new URL(page.output, args.siteUrl).href;
    const image = new URL("images/wqf-docs-og.png", args.siteUrl).href;
    const title = pageTitle(page);
    tags.push(
      `<link rel="canonical" href="${escapeHtml(url)}" />`,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
      ...(description === ""
        ? []
        : [`<meta property="og:description" content="${escapeHtml(description)}" />`]),
      `<meta property="og:type" content="${page.output === "index.html" ? "website" : "article"}" />`,
      `<meta property="og:site_name" content="${SITE_NAME}" />`,
      `<meta property="og:url" content="${escapeHtml(url)}" />`,
      `<meta property="og:image" content="${escapeHtml(image)}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
      `<script type="application/ld+json">${JSON.stringify({
        "@context": "https://schema.org",
        "@type": page.output === "index.html" ? "WebSite" : "TechArticle",
        [page.output === "index.html" ? "name" : "headline"]: page.title,
        url,
        inLanguage: "en",
        ...(description === "" ? {} : { description }),
        ...(page.output === "index.html"
          ? {}
          : { isPartOf: { "@type": "WebSite", name: SITE_NAME, url: args.siteUrl } }),
      }).replace(/</g, "\\u003c")}</script>`,
    );
  }
  return tags.map((tag) => `    ${tag}`).join("\n");
}

function renderLayout(
  page: Page,
  content: string,
  nav: string,
  toc: string,
  pager: string,
): string {
  const apiLink = existsSync(join(outputDir, "api", "index.html"))
    ? `\n        <a class="wqf-docs-nav__link" href="api/index.html">API reference ↗</a>`
    : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(pageTitle(page))}</title>
${renderSeoHead(page)}
    <link rel="icon" href="logo.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="katex/katex.min.css" />
    <link rel="stylesheet" href="docs.css" />
  </head>
  <body>
    <header class="wqf-docs-header">
      <button class="wqf-docs-menu-toggle" type="button" aria-expanded="false" aria-controls="wqf-docs-menu" aria-label="Toggle documentation menu">
        <span class="wqf-docs-hamburger" aria-hidden="true"><span></span><span></span><span></span></span>
      </button>
      <a class="wqf-docs-header__brand" href="index.html"><img class="wqf-docs-header__logo" src="logo.svg" alt="" />web-quiz-framework</a>
      <a class="wqf-docs-header__demo" href="../index.html">Live demo <span aria-hidden="true">→</span></a>
    </header>
    <div class="wqf-docs-layout">
      <main class="wqf-docs-content">
${content}
${pager}
      </main>
      <div id="wqf-docs-menu" class="wqf-docs-menu">
        <nav class="wqf-docs-nav" aria-label="Documentation">
          <button class="wqf-docs-collapse" type="button" aria-expanded="true" aria-controls="wqf-docs-nav-links" aria-label="Toggle sidebar">
            <span class="wqf-docs-hamburger" aria-hidden="true"><span></span><span></span><span></span></span>
          </button>
          <p class="wqf-docs-nav__title">Documentation</p>
          <label class="wqf-docs-search">
            <span class="wqf-docs-search__label">Search</span>
            <input id="wqf-docs-search" type="search" placeholder="Search docs…" autocomplete="off" />
          </label>
          <ul id="wqf-docs-search-results" class="wqf-docs-search__results" hidden></ul>
          <div id="wqf-docs-nav-links" class="wqf-docs-nav__links">
          ${nav}${apiLink}
          </div>
        </nav>
        ${toc}
      </div>
    </div>
    <script src="search-index.js" defer></script>
    <script src="docs.js" defer></script>
  </body>
</html>
`;
}

const DOCS_CSS = `:root {
  color-scheme: light dark;
  --wqf-docs-bg: #f8fafc;
  --wqf-docs-surface: #ffffff;
  --wqf-docs-text: #0f172a;
  --wqf-docs-muted: #475569;
  --wqf-docs-border: #cbd5e1;
  --wqf-docs-accent: #2563eb;
  --wqf-docs-mono: ui-monospace, SFMono-Regular, monospace;
}

@media (prefers-color-scheme: dark) {
  :root {
    --wqf-docs-bg: #0b1120;
    --wqf-docs-surface: #111827;
    --wqf-docs-text: #e2e8f0;
    --wqf-docs-muted: #94a3b8;
    --wqf-docs-border: #334155;
    --wqf-docs-accent: #60a5fa;
  }
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--wqf-docs-bg);
  color: var(--wqf-docs-text);
  font-family: system-ui, -apple-system, sans-serif;
  line-height: 1.65;
}

.wqf-docs-header {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 1.5rem;
  background: color-mix(in srgb, var(--wqf-docs-bg) 92%, transparent);
  backdrop-filter: blur(6px);
  border-bottom: 1px solid var(--wqf-docs-border);
}

.wqf-docs-header__brand {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  font-weight: 700;
  color: var(--wqf-docs-text);
  text-decoration: none;
}

.wqf-docs-header__logo {
  width: 1.75rem;
  height: 1.75rem;
}

.wqf-docs-header__demo {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0.7rem;
  border: 1px solid var(--wqf-docs-border);
  color: var(--wqf-docs-accent);
  font-size: 0.875rem;
  text-decoration: none;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.wqf-docs-header__demo:active {
  transform: translateY(1px);
  filter: brightness(0.92);
}

.wqf-docs-menu-toggle,
.wqf-docs-collapse {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  border: 1px solid var(--wqf-docs-border);
  background: var(--wqf-docs-surface);
  color: var(--wqf-docs-text);
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.wqf-docs-menu-toggle {
  display: none;
}

.wqf-docs-collapse {
  align-self: flex-start;
  margin-bottom: 0.35rem;
}

.wqf-docs-menu-toggle:active,
.wqf-docs-collapse:active {
  transform: translateY(1px);
  filter: brightness(0.92);
}

.wqf-docs-hamburger {
  display: inline-flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  width: 16px;
  height: 14px;
}

.wqf-docs-hamburger > span {
  display: block;
  height: 2px;
  background: currentColor;
  transition: transform 0.2s ease, opacity 0.2s ease;
}

[aria-expanded="true"] .wqf-docs-hamburger > span:nth-child(1) {
  transform: translateY(5px) rotate(45deg);
}

[aria-expanded="true"] .wqf-docs-hamburger > span:nth-child(2) {
  opacity: 0;
}

[aria-expanded="true"] .wqf-docs-hamburger > span:nth-child(3) {
  transform: translateY(-5px) rotate(-45deg);
}

@media (hover: hover) and (pointer: fine) {
  .wqf-docs-header__demo:hover,
  .wqf-docs-menu-toggle:hover,
  .wqf-docs-collapse:hover {
    background: var(--wqf-docs-accent);
    border-color: var(--wqf-docs-accent);
    color: var(--wqf-docs-bg);
  }
}

.wqf-docs-layout {
  display: grid;
  grid-template-columns: 15rem minmax(0, 1fr) 13rem;
  gap: 2rem;
  max-width: 88rem;
  margin: 0 auto;
  padding: 1.5rem;
  transition: grid-template-columns 0.25s ease;
}

.wqf-docs-content { grid-column: 2; grid-row: 1; }
.wqf-docs-nav { grid-column: 1; grid-row: 1; }
.wqf-docs-toc { grid-column: 3; grid-row: 1; }
.wqf-docs-menu { display: contents; }

@media (max-width: 1100px) {
  .wqf-docs-layout { grid-template-columns: 1fr; gap: 1rem; }
}

.wqf-docs-nav {
  position: sticky;
  top: 4.5rem;
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  font-size: 0.9rem;
  max-height: calc(100vh - 6rem);
  overflow-y: auto;
}

.wqf-docs-nav__title {
  margin: 0 0 0.4rem;
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--wqf-docs-muted);
}

.wqf-docs-nav__links { display: flex; flex-direction: column; }

.wqf-docs-nav__group { display: flex; flex-direction: column; margin-bottom: 1.1rem; }

.wqf-docs-nav__group-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 0.35rem;
  font-size: 0.68rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--wqf-docs-text);
}

.wqf-docs-nav__group-title::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--wqf-docs-border);
}

.wqf-docs-nav__link {
  padding: 0.28rem 0.6rem 0.28rem 0.9rem;
  color: var(--wqf-docs-muted);
  text-decoration: none;
  border-left: 2px solid transparent;
}

.wqf-docs-nav__link:hover { color: var(--wqf-docs-accent); }

.wqf-docs-nav__link--active {
  color: var(--wqf-docs-accent);
  border-left-color: var(--wqf-docs-accent);
  font-weight: 600;
}

.wqf-docs-search { display: flex; flex-direction: column; gap: 0.25rem; margin-bottom: 0.5rem; }
.wqf-docs-search__label { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--wqf-docs-muted); }

.wqf-docs-search input {
  font: inherit;
  font-size: 0.875rem;
  color: var(--wqf-docs-text);
  background: var(--wqf-docs-surface);
  border: 1px solid var(--wqf-docs-border);
  padding: 0.35rem 0.5rem;
}

.wqf-docs-search__results {
  list-style: none;
  margin: 0 0 0.5rem;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  font-size: 0.8125rem;
}

.wqf-docs-search__results a { color: var(--wqf-docs-accent); font-weight: 600; text-decoration: none; }
.wqf-docs-search__results p { margin: 0.1rem 0 0; color: var(--wqf-docs-muted); }
.wqf-docs-search__empty { color: var(--wqf-docs-muted); }

.wqf-docs-toc {
  position: sticky;
  top: 4.5rem;
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  font-size: 0.8125rem;
  max-height: calc(100vh - 6rem);
  overflow-y: auto;
}

.wqf-docs-toc__title {
  margin: 0 0 0.35rem;
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--wqf-docs-muted);
}

.wqf-docs-toc__link { color: var(--wqf-docs-muted); text-decoration: none; padding: 0.1rem 0; }
.wqf-docs-toc__link:hover { color: var(--wqf-docs-accent); }
.wqf-docs-toc__link--h3 { padding-left: 0.85rem; font-size: 0.95em; }

.wqf-docs-anchor {
  margin-left: 0.25rem;
  color: var(--wqf-docs-muted);
  text-decoration: none;
  opacity: 0;
}

.wqf-docs-content h2:hover .wqf-docs-anchor,
.wqf-docs-content h3:hover .wqf-docs-anchor,
.wqf-docs-content h4:hover .wqf-docs-anchor,
.wqf-docs-anchor:focus-visible { opacity: 1; }

.wqf-docs-content {
  min-width: 0;
  background: var(--wqf-docs-surface);
  border: 1px solid var(--wqf-docs-border);
  padding: 2rem 2.5rem;
}

@media (max-width: 1100px) {
  .wqf-docs-content { padding: 1.25rem; }
}

.wqf-docs-content h1, .wqf-docs-content h2, .wqf-docs-content h3, .wqf-docs-content h4 {
  line-height: 1.25;
  margin: 1.6em 0 0.5em;
  scroll-margin-top: 5rem;
}

.wqf-docs-content h1 { margin-top: 0; font-size: 2rem; }
.wqf-docs-content h2 { font-size: 1.45rem; border-bottom: 1px solid var(--wqf-docs-border); padding-bottom: 0.25rem; }
.wqf-docs-content h3 { font-size: 1.15rem; }
.wqf-docs-content a { color: var(--wqf-docs-accent); }
.wqf-docs-content code { font-family: var(--wqf-docs-mono); font-size: 0.9em; }

.wqf-docs-content :not(pre) > code {
  background: color-mix(in srgb, var(--wqf-docs-border) 30%, transparent);
  padding: 0.1rem 0.35rem;
}

.wqf-docs-content pre {
  position: relative;
  overflow-x: auto;
  padding: 0.85rem 1rem;
  border: 1px solid var(--wqf-docs-border);
  background: var(--wqf-docs-bg);
  font-size: 0.85rem;
}

.wqf-docs-content pre.shiki { background: var(--shiki-light-bg, var(--wqf-docs-bg)); }
.wqf-docs-content pre.shiki,
.wqf-docs-content pre.shiki span { color: var(--shiki-light); }

@media (prefers-color-scheme: dark) {
  .wqf-docs-content pre.shiki { background: var(--shiki-dark-bg, var(--wqf-docs-bg)); }
  .wqf-docs-content pre.shiki,
  .wqf-docs-content pre.shiki span { color: var(--shiki-dark); }
}

.wqf-docs-copy {
  position: absolute;
  top: 0.35rem;
  right: 0.35rem;
  font: inherit;
  font-size: 0.7rem;
  padding: 0.1rem 0.45rem;
  border: 1px solid var(--wqf-docs-border);
  background: var(--wqf-docs-surface);
  color: var(--wqf-docs-muted);
  cursor: pointer;
}

.wqf-docs-content table { display: block; width: 100%; overflow-x: auto; border-collapse: collapse; }
.wqf-docs-content th, .wqf-docs-content td { border: 1px solid var(--wqf-docs-border); padding: 0.35rem 0.6rem; text-align: left; }

.wqf-docs-content blockquote {
  margin: 1rem 0;
  padding: 0.25rem 1rem;
  border-left: 3px solid var(--wqf-docs-border);
  color: var(--wqf-docs-muted);
}

.wqf-docs-content img { max-width: 100%; height: auto; }
.wqf-docs-content .katex-display { overflow-x: auto; overflow-y: hidden; }

.wqf-docs-pager {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 2.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--wqf-docs-border);
}

.wqf-docs-pager__link {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  max-width: 48%;
  color: var(--wqf-docs-text);
  text-decoration: none;
  border: 1px solid var(--wqf-docs-border);
  padding: 0.5rem 0.75rem;
  font-weight: 600;
}

.wqf-docs-pager__link span { font-size: 0.75rem; font-weight: 400; color: var(--wqf-docs-muted); }
.wqf-docs-pager__link:hover { border-color: var(--wqf-docs-accent); color: var(--wqf-docs-accent); }
.wqf-docs-pager__link--next { margin-left: auto; text-align: right; }

/* Mobile navigation (declared last so it wins over the base nav/toc rules). */
@media (max-width: 1100px) {
  .wqf-docs-content { grid-column: 1; }
  .wqf-docs-menu-toggle { display: inline-flex; }
  .wqf-docs-collapse { display: none; }
  .wqf-docs-menu {
    position: fixed;
    inset: 0;
    z-index: 9;
    display: flex;
    flex-direction: column;
    gap: 1rem;
    padding: 4rem 1rem 1rem;
    overflow-y: auto;
    background: var(--wqf-docs-surface);
    opacity: 0;
    visibility: hidden;
    transform: translateY(-0.5rem);
    transition: opacity 0.2s ease, transform 0.2s ease, visibility 0.2s;
  }
  body.wqf-docs-menu-open .wqf-docs-menu {
    opacity: 1;
    visibility: visible;
    transform: translateY(0);
  }
  .wqf-docs-nav,
  .wqf-docs-toc {
    position: static;
    max-height: none;
    display: flex;
  }
  .wqf-docs-toc {
    order: -1;
    border: 1px solid var(--wqf-docs-border);
    padding: 0.75rem;
  }
}

@media (min-width: 1101px) {
  body.wqf-docs-nav-collapsed .wqf-docs-layout {
    grid-template-columns: 3rem minmax(0, 1fr) 13rem;
  }
  .wqf-docs-nav {
    overflow: hidden;
  }
  .wqf-docs-nav > :not(.wqf-docs-collapse) {
    transition: opacity 0.15s ease;
  }
  body.wqf-docs-nav-collapsed .wqf-docs-nav > :not(.wqf-docs-collapse) {
    opacity: 0;
    pointer-events: none;
  }
}
`;

const DOCS_JS = `(() => {
  const menuToggle = document.querySelector(".wqf-docs-menu-toggle");
  const closeMenu = () => {
    if (!menuToggle) return;
    menuToggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("wqf-docs-menu-open");
  };
  if (menuToggle) {
    menuToggle.addEventListener("click", () => {
      const open = menuToggle.getAttribute("aria-expanded") !== "true";
      menuToggle.setAttribute("aria-expanded", String(open));
      document.body.classList.toggle("wqf-docs-menu-open", open);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeMenu();
    });
  }

  const collapse = document.querySelector(".wqf-docs-collapse");
  if (collapse) {
    const key = "wqf-docs-nav-collapsed";
    const apply = (collapsed) => {
      document.body.classList.toggle("wqf-docs-nav-collapsed", collapsed);
      collapse.setAttribute("aria-expanded", String(!collapsed));
    };
    let stored = null;
    try {
      stored = localStorage.getItem(key);
    } catch {}
    apply(stored === "true");
    collapse.addEventListener("click", () => {
      const collapsed = !document.body.classList.contains("wqf-docs-nav-collapsed");
      apply(collapsed);
      try {
        localStorage.setItem(key, String(collapsed));
      } catch {}
    });
  }

  const index = window.__WQF_DOCS_INDEX__ || [];
  const input = document.getElementById("wqf-docs-search");
  const results = document.getElementById("wqf-docs-search-results");

  if (input && results) {
    input.addEventListener("input", () => {
      const query = input.value.trim().toLowerCase();
      results.replaceChildren();
      if (query.length < 2) {
        results.hidden = true;
        return;
      }
      results.hidden = false;
      let shown = 0;
      for (const entry of index) {
        const at = (entry.title + " " + entry.text).toLowerCase().indexOf(query);
        if (at < 0) continue;
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = entry.page;
        link.textContent = entry.title;
        const snippet = document.createElement("p");
        const start = Math.max(0, at - 50);
        snippet.textContent =
          (start > 0 ? "…" : "") +
          entry.text.slice(start, start + 140) +
          (start + 140 < entry.text.length ? "…" : "");
        item.append(link, snippet);
        results.append(item);
        shown += 1;
        if (shown >= 8) break;
      }
      if (shown === 0) {
        const empty = document.createElement("li");
        empty.className = "wqf-docs-search__empty";
        empty.textContent = "No matches";
        results.append(empty);
      }
    });
  }

  for (const pre of document.querySelectorAll(".wqf-docs-content pre")) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "wqf-docs-copy";
    button.textContent = "Copy";
    button.setAttribute("aria-label", "Copy code");
    button.addEventListener("click", () => {
      const code = pre.querySelector("code")?.textContent ?? pre.textContent ?? "";
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(code).then(() => {
        button.textContent = "Copied";
        setTimeout(() => {
          button.textContent = "Copy";
        }, 1500);
      });
    });
    pre.append(button);
  }
})();
`;

/** Adds the docs pages (and the API reference) to the sitemap, creating it when there is none. */
function writeSitemap(outputs: readonly string[]): void {
  const siteUrl = args.siteUrl as string;
  const paths = existsSync(join(outputDir, "api", "index.html"))
    ? [...outputs, "api/"]
    : [...outputs];
  const entries = paths
    .map((path) => `  <url>\n    <loc>${escapeHtml(new URL(path, siteUrl).href)}</loc>\n  </url>`)
    .join("\n");
  const target = resolve(args.sitemap ?? join(outputDir, "sitemap.xml"));
  if (args.sitemap !== undefined && existsSync(target)) {
    const existing = readFileSync(target, "utf8");
    if (!existing.includes("</urlset>")) {
      throw new Error(`${target} is not a sitemap (no </urlset>)`);
    }
    writeFileSync(target, existing.replace("</urlset>", `${entries}\n</urlset>`), "utf8");
    return;
  }
  writeFileSync(
    target,
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`,
    "utf8",
  );
}

async function main(): Promise<void> {
  const groups: NavGroup[] = NAV_GROUPS.map((group) => ({
    title: group.title,
    files: group.files.filter((key) => existsSync(join(root, key))),
  }));
  const grouped = new Set(groups.flatMap((group) => group.files));
  const ungrouped = readdirSync(docsDir)
    .filter((name) => name.endsWith(".md"))
    .map((name) => `docs/${name}`)
    .filter((key) => !grouped.has(key))
    .sort();
  if (ungrouped.length > 0) {
    groups.push({ title: "Other", files: ungrouped });
  }

  const sources = groups.flatMap((group) => group.files.map((key) => join(root, key)));

  const pageMap = new Map(sources.map((file) => [file, outputNameFor(file)]));
  const pages: Page[] = [];
  for (const file of sources) {
    const markdown = readFileSync(file, "utf8");
    const compiled = await compileRichText(markdown);
    const anchored = addHeadingAnchors(compiled);
    const key = relative(root, file);
    const title = titleOf(markdown, basename(file, ".md"));
    pages.push({
      file,
      key,
      output: outputNameFor(file),
      title,
      label: NAV_LABELS[key] ?? title,
      html: anchored.html,
      headings: anchored.headings,
      description: descriptionOf(anchored.html),
    });
  }

  const searchIndex = pages.map((page) => ({
    page: page.output,
    title: page.title,
    text: stripHtml(page.html).slice(0, 12_000),
  }));

  mkdirSync(outputDir, { recursive: true });
  pages.forEach((page, index) => {
    const content = copyImages(rewriteLinks(page.html, page.file, pageMap), page.file);
    writeFileSync(
      join(outputDir, page.output),
      renderLayout(
        page,
        content,
        renderNav(pages, groups, page.output),
        renderToc(page.headings),
        renderPager(pages, index),
      ),
      "utf8",
    );
  });
  writeFileSync(join(outputDir, "docs.css"), DOCS_CSS, "utf8");
  copyFileSync(join(root, "assets", "wqf-logo.svg"), join(outputDir, "logo.svg"));
  writeFileSync(join(outputDir, "docs.js"), DOCS_JS, "utf8");
  writeFileSync(
    join(outputDir, "search-index.js"),
    `window.__WQF_DOCS_INDEX__ = ${JSON.stringify(searchIndex)};\n`,
    "utf8",
  );

  const katexDist = dirname(createRequire(import.meta.url).resolve("katex"));
  mkdirSync(join(outputDir, "katex"), { recursive: true });
  copyFileSync(join(katexDist, "katex.min.css"), join(outputDir, "katex", "katex.min.css"));
  cpSync(join(katexDist, "fonts"), join(outputDir, "katex", "fonts"), { recursive: true });

  if (args.siteUrl !== undefined) {
    mkdirSync(join(outputDir, "images"), { recursive: true });
    copyFileSync(
      join(root, "assets", "wqf-docs-og.png"),
      join(outputDir, "images", "wqf-docs-og.png"),
    );
    writeSitemap(pages.map((page) => page.output));
  }

  console.log(`Wrote ${pages.length} documentation pages to ${outputDir}`);
}

await main();
