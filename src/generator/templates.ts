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
  /** Present when `includeSources` is enabled in the site config. */
  source?: { format: "json" | "md"; text: string };
}

export interface CatalogData {
  title: string;
  description: string;
  logo?: string;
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

/** Looks up a UI string override from the site config, falling back to English. */
function message(site: SiteConfig, key: string, fallback: string): string {
  return site.messages[key] ?? fallback;
}

const LIVE_RELOAD_SCRIPT = `new EventSource("/__wqf_reload").onmessage = () => location.reload();`;

interface MetaTag {
  attribute: "name" | "property";
  key: string;
  content: string;
}

interface DocumentOptions {
  title: string;
  description: string;
  theme: string;
  colorScheme: string;
  locale: string;
  stylesheets: string[];
  faviconHref: string;
  meta: MetaTag[];
  body: string[];
  noscript?: string;
  analyticsSnippet?: string;
  liveReload?: boolean;
}

function renderMetaTags(meta: MetaTag[]): string {
  return meta
    .map(
      (tag) =>
        `    <meta ${tag.attribute}="${escapeHtml(tag.key)}" content="${escapeHtml(tag.content)}" />`,
    )
    .join("\n");
}

function renderDocument(options: DocumentOptions): string {
  const stylesheets = options.stylesheets
    .map((href) => `    <link rel="stylesheet" href="${escapeHtml(href)}" />`)
    .join("\n");
  const liveReload =
    options.liveReload === true ? `\n    <script type="module">${LIVE_RELOAD_SCRIPT}</script>` : "";
  const noscript =
    options.noscript === undefined
      ? ""
      : `    <noscript class="wqf-noscript">${options.noscript}</noscript>\n`;
  const analytics = options.analyticsSnippet ?? "";
  return `<!doctype html>
<html lang="${escapeHtml(options.locale)}" data-wqf-theme="${escapeHtml(options.theme)}" data-wqf-color-scheme="${escapeHtml(options.colorScheme)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(options.title)}</title>
    <meta name="description" content="${escapeHtml(options.description)}" />
${renderMetaTags(options.meta)}
    <link rel="icon" href="${escapeHtml(options.faviconHref)}" />
${stylesheets}
  </head>
  <body>
${noscript}    ${options.body.join("\n    ")}${liveReload}
    ${analytics}
  </body>
</html>
`;
}

function sharingMeta(title: string, description: string, site: string, type: string): MetaTag[] {
  return [
    { attribute: "property", key: "og:title", content: title },
    { attribute: "property", key: "og:description", content: description },
    { attribute: "property", key: "og:type", content: type },
    { attribute: "property", key: "og:site_name", content: site },
    { attribute: "name", key: "twitter:card", content: "summary" },
  ];
}

function scriptTags(scripts: string[]): string[] {
  return scripts.map((src) => `<script type="module" src="${escapeHtml(src)}"></script>`);
}

function uiDataScript(site: SiteConfig): string {
  return `<script type="application/json" id="wqf-ui-data">${embedJson({
    locale: site.locale,
    messages: site.messages,
  })}</script>`;
}

function footer(site: SiteConfig): string {
  if (site.footerLinks.length === 0) {
    return "";
  }
  const links = site.footerLinks
    .map((link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`)
    .join("");
  return `<footer class="wqf-footer">${links}</footer>`;
}

/** Catalog page shell with embedded quiz metadata for the client app. */
export function renderCatalogPage(options: CatalogPageOptions): string {
  const { site, data, assets } = options;
  const noscriptQuizzes = data.quizzes
    .map(
      (quiz) =>
        `<li><a href="quizzes/${escapeHtml(quiz.slug)}/index.html">${escapeHtml(quiz.title)}</a></li>`,
    )
    .join("");
  return renderDocument({
    title: site.title,
    description: site.description,
    theme: site.theme,
    colorScheme: site.colorScheme,
    locale: site.locale,
    stylesheets: assets.stylesheets,
    faviconHref: options.faviconHref,
    meta: sharingMeta(site.title, site.description, site.title, "website"),
    noscript: `<h1>${escapeHtml(site.title)}</h1><p>${escapeHtml(site.description)}</p><ul>${noscriptQuizzes}</ul><p>${escapeHtml(
      message(site, "noscript.catalog", "Enable JavaScript to search and filter quizzes."),
    )}</p>`,
    analyticsSnippet: site.analyticsSnippet,
    liveReload: options.liveReload,
    body: [
      '<div id="wqf-root"></div>',
      uiDataScript(site),
      `<script type="application/json" id="wqf-catalog-data">${embedJson(data)}</script>`,
      ...scriptTags(assets.scripts),
      footer(site),
    ],
  });
}

/** Individual quiz page shell with the compiled quiz payload embedded. */
export function renderQuizPage(options: QuizPageOptions): string {
  const { site, quiz, assets } = options;
  const theme = quiz.settings.theme === "default" ? site.theme : quiz.settings.theme;
  const description = quiz.description !== "" ? quiz.description : site.description;
  return renderDocument({
    title: `${quiz.title} · ${site.title}`,
    description,
    theme,
    colorScheme: site.colorScheme,
    locale: site.locale,
    stylesheets: assets.stylesheets,
    faviconHref: options.faviconHref,
    meta: sharingMeta(quiz.title, description, site.title, "article"),
    noscript: `<h1>${escapeHtml(quiz.title)}</h1><p>${escapeHtml(description)}</p>${
      quiz.intro ?? ""
    }<p>${escapeHtml(
      message(
        site,
        "noscript.quiz",
        "This quiz requires JavaScript. Please enable it to continue.",
      ),
    )}</p>`,
    analyticsSnippet: site.analyticsSnippet,
    liveReload: options.liveReload,
    body: [
      '<div id="wqf-root"></div>',
      uiDataScript(site),
      `<script type="application/json" id="wqf-quiz-data">${embedJson(quiz)}</script>`,
      ...scriptTags(assets.scripts),
      footer(site),
    ],
  });
}
