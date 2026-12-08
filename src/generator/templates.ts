import type { CompiledQuiz, SiteConfig } from "../schema";

/** Hashed bundle URLs (already prefixed with the site base path). */
export interface PageAssets {
  scripts: string[];
  stylesheets: string[];
}

export interface CatalogQuizEntry {
  slug: string;
  title: string;
  description: string;
  category?: string;
  difficulty?: string;
  tags: string[];
  estimatedMinutes?: number;
  questionCount: number;
}

export interface CatalogData {
  title: string;
  description: string;
  quizzes: CatalogQuizEntry[];
}

export interface CatalogPageOptions {
  site: SiteConfig;
  data: CatalogData;
  assets: PageAssets;
  faviconHref: string;
  liveReload?: boolean;
}

export interface QuizPageOptions {
  site: SiteConfig;
  quiz: CompiledQuiz;
  assets: PageAssets;
  faviconHref: string;
  liveReload?: boolean;
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapes text for HTML element content and quoted attributes. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

/** Serializes JSON for an inline `<script type="application/json">` block. */
export function embedJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

const LIVE_RELOAD_SCRIPT = `new EventSource("/__wqf_reload").onmessage = () => location.reload();`;

interface DocumentOptions {
  title: string;
  theme: string;
  colorScheme: string;
  stylesheets: string[];
  faviconHref: string;
  body: string[];
  liveReload?: boolean;
}

function renderDocument(options: DocumentOptions): string {
  const stylesheets = options.stylesheets
    .map((href) => `    <link rel="stylesheet" href="${escapeHtml(href)}" />`)
    .join("\n");
  const liveReload =
    options.liveReload === true ? `\n    <script type="module">${LIVE_RELOAD_SCRIPT}</script>` : "";
  return `<!doctype html>
<html lang="en" data-wqf-theme="${escapeHtml(options.theme)}" data-wqf-color-scheme="${escapeHtml(options.colorScheme)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(options.title)}</title>
    <link rel="icon" href="${escapeHtml(options.faviconHref)}" />
${stylesheets}
  </head>
  <body>
    ${options.body.join("\n    ")}${liveReload}
  </body>
</html>
`;
}

function scriptTags(scripts: string[]): string[] {
  return scripts.map((src) => `<script type="module" src="${escapeHtml(src)}"></script>`);
}

/** Catalog page shell with embedded quiz metadata for the client app. */
export function renderCatalogPage(options: CatalogPageOptions): string {
  const { site, data, assets } = options;
  return renderDocument({
    title: site.title,
    theme: site.theme,
    colorScheme: site.colorScheme,
    stylesheets: assets.stylesheets,
    faviconHref: options.faviconHref,
    body: [
      '<div id="wqf-root"></div>',
      `<script type="application/json" id="wqf-catalog-data">${embedJson(data)}</script>`,
      ...scriptTags(assets.scripts),
    ],
    liveReload: options.liveReload,
  });
}

/** Individual quiz page shell with the compiled quiz payload embedded. */
export function renderQuizPage(options: QuizPageOptions): string {
  const { site, quiz, assets } = options;
  const theme = quiz.settings.theme === "default" ? site.theme : quiz.settings.theme;
  return renderDocument({
    title: `${quiz.title} · ${site.title}`,
    theme,
    colorScheme: site.colorScheme,
    stylesheets: assets.stylesheets,
    faviconHref: options.faviconHref,
    body: [
      '<div id="wqf-root"></div>',
      `<script type="application/json" id="wqf-quiz-data">${embedJson(quiz)}</script>`,
      ...scriptTags(assets.scripts),
    ],
    liveReload: options.liveReload,
  });
}
