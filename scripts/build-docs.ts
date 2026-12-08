#!/usr/bin/env tsx
import { copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileRichText } from "../src/content";

const root = fileURLToPath(new URL("..", import.meta.url));
const docsDir = join(root, "docs");
const outputDir = resolve(process.argv[2] ?? join(root, "docs-site"));

/** Preferred reading order for the docs folder. */
const DOC_ORDER = ["GUIDE.md", "LLM.md", "SCHEMA.md", "DESIGN.md", "ARCHITECTURE.md", "PLAN.md"];

interface Page {
  file: string;
  output: string;
  title: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

function renderNav(pages: readonly Page[], active: string): string {
  return pages
    .map(
      (page) =>
        `<a class="wqf-docs-nav__link${page.output === active ? " wqf-docs-nav__link--active" : ""}" href="${page.output}">${escapeHtml(page.title)}</a>`,
    )
    .join("\n      ");
}

function renderLayout(page: Page, content: string, nav: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(page.title)} · web-quiz-framework</title>
    <link rel="stylesheet" href="katex/katex.min.css" />
    <link rel="stylesheet" href="docs.css" />
  </head>
  <body>
    <header class="wqf-docs-header">
      <a class="wqf-docs-header__brand" href="index.html">web-quiz-framework</a>
      <a class="wqf-docs-header__demo" href="../index.html">Live demo →</a>
    </header>
    <div class="wqf-docs-layout">
      <nav class="wqf-docs-nav" aria-label="Documentation">
        <p class="wqf-docs-nav__title">Documentation</p>
        ${nav}
      </nav>
      <main class="wqf-docs-content">
${content}
      </main>
    </div>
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
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 1.5rem;
  background: color-mix(in srgb, var(--wqf-docs-bg) 92%, transparent);
  backdrop-filter: blur(6px);
  border-bottom: 1px solid var(--wqf-docs-border);
}

.wqf-docs-header__brand {
  font-weight: 700;
  color: var(--wqf-docs-text);
  text-decoration: none;
}

.wqf-docs-header__demo {
  color: var(--wqf-docs-accent);
  font-size: 0.875rem;
  text-decoration: none;
}

.wqf-docs-layout {
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr);
  gap: 2rem;
  max-width: 78rem;
  margin: 0 auto;
  padding: 1.5rem;
}

@media (max-width: 820px) {
  .wqf-docs-layout { grid-template-columns: 1fr; }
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

.wqf-docs-nav__link {
  padding: 0.25rem 0.6rem;
  border-radius: 0;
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

.wqf-docs-content {
  min-width: 0;
  background: var(--wqf-docs-surface);
  border: 1px solid var(--wqf-docs-border);
  padding: 2rem 2.5rem;
}

@media (max-width: 820px) {
  .wqf-docs-content { padding: 1.25rem; }
}

.wqf-docs-content h1, .wqf-docs-content h2, .wqf-docs-content h3, .wqf-docs-content h4 {
  line-height: 1.25;
  margin: 1.6em 0 0.5em;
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

.wqf-docs-content table {
  display: block;
  width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
}

.wqf-docs-content th, .wqf-docs-content td {
  border: 1px solid var(--wqf-docs-border);
  padding: 0.35rem 0.6rem;
  text-align: left;
}

.wqf-docs-content blockquote {
  margin: 1rem 0;
  padding: 0.25rem 1rem;
  border-left: 3px solid var(--wqf-docs-border);
  color: var(--wqf-docs-muted);
}

.wqf-docs-content img { max-width: 100%; height: auto; }
.wqf-docs-content .katex-display { overflow-x: auto; overflow-y: hidden; }
`;

async function main(): Promise<void> {
  const docNames = readdirSync(docsDir).filter((name) => name.endsWith(".md"));
  const orderedDocs = [...docNames].sort((a, b) => {
    const aIndex = DOC_ORDER.indexOf(a);
    const bIndex = DOC_ORDER.indexOf(b);
    return (
      (aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex) -
        (bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex) || a.localeCompare(b)
    );
  });

  const sources = [
    join(root, "README.md"),
    ...orderedDocs.map((name) => join(docsDir, name)),
    join(root, "AGENTS.md"),
    join(root, "CONTRIBUTING.md"),
  ];

  const pageMap = new Map(sources.map((file) => [file, outputNameFor(file)]));
  const pages: Page[] = [];
  for (const file of sources) {
    const markdown = readFileSync(file, "utf8");
    pages.push({
      file,
      output: outputNameFor(file),
      title: titleOf(markdown, basename(file, ".md")),
      html: await compileRichText(markdown),
    });
  }

  mkdirSync(outputDir, { recursive: true });
  for (const page of pages) {
    const content = rewriteLinks(page.html, page.file, pageMap);
    writeFileSync(
      join(outputDir, page.output),
      renderLayout(page, content, renderNav(pages, page.output)),
      "utf8",
    );
  }
  writeFileSync(join(outputDir, "docs.css"), DOCS_CSS, "utf8");

  const katexDist = dirname(createRequire(import.meta.url).resolve("katex"));
  mkdirSync(join(outputDir, "katex"), { recursive: true });
  copyFileSync(join(katexDist, "katex.min.css"), join(outputDir, "katex", "katex.min.css"));
  cpSync(join(katexDist, "fonts"), join(outputDir, "katex", "fonts"), { recursive: true });

  console.log(`Wrote ${pages.length} documentation pages to ${outputDir}`);
}

await main();
