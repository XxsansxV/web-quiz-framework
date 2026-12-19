import { createRequire } from "node:module";
import { splitCompiledQuiz } from "../engine";
import { localeDirection } from "./locales";
import { generateM3SeedTokens, renderSeedThemeCss } from "./m3-seed";
import type { PageSeo } from "./seo";
import type { CompiledQuiz, SiteConfig } from "../schema";

const FRAMEWORK_REPOSITORY = "https://github.com/XxsansxV/web-quiz-framework";
const PACKAGE_VERSION = (
  createRequire(import.meta.url)("../../package.json") as { version: string }
).version;

const FOOTER_ICONS: Record<string, string> = {
  github:
    '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>',
  npm: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="currentColor"><path d="M0 0v16h16V0H0Zm13 13H8V5H5v8H3V3h10v10Z"/></svg>',
  link: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6.5 9.5 9.5 6.5M5 11l-1 1a2.5 2.5 0 0 1-3.5-3.5l2-2A2.5 2.5 0 0 1 6 6m4 4a2.5 2.5 0 0 0 3.5-.5l2-2A2.5 2.5 0 0 0 12 4l-1 1"/></svg>',
};

/** Hashed bundle URLs (already prefixed with the site base path). */
export interface PageAssets {
  scripts: string[];
  stylesheets: string[];
}

export interface CatalogQuizEntry {
  slug: string;
  title: string;
  description: string;
  /** Language of the quiz's text (BCP 47), when the quiz sets one. */
  lang?: string;
  cover?: CompiledQuiz["cover"];
  category?: string;
  difficulty?: string;
  tags: string[];
  /** Values for the site's custom filters (`CatalogData.filters`), by filter key. */
  filters?: Record<string, string[]>;
  estimatedMinutes?: number;
  questionCount: number;
  /** Present when `includeSources` is enabled in the site config. */
  source?: { format: "json" | "md"; text: string };
}

export interface CatalogData {
  title: string;
  description: string;
  logo?: string;
  /** Custom filters from `catalogFilters`, each with the values quizzes use, in display order. */
  filters?: CatalogFilterData[];
  quizzes: CatalogQuizEntry[];
}

export interface CatalogFilterData {
  key: string;
  label: string;
  values: string[];
}

export interface CatalogPageOptions {
  site: SiteConfig;
  data: CatalogData;
  assets: PageAssets;
  /** Font files to preload (from the config's `fonts`). */
  fontPreloads?: readonly string[];
  faviconHref: string;
  seo?: PageSeo;
  liveReload?: boolean;
}

export interface QuizPageOptions {
  site: SiteConfig;
  quiz: CompiledQuiz;
  assets: PageAssets;
  /** Font files to preload (from the config's `fonts`). */
  fontPreloads?: readonly string[];
  faviconHref: string;
  seo?: PageSeo;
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
  fontPreloads?: readonly string[];
  /** Inline `@layer wqf-theme` M3 seed palette CSS generated at build time. */
  seedCss?: string;
  /** Light/dark background colors used for `<meta name="theme-color">`. */
  themeColor: { light: string; dark: string };
  faviconHref: string;
  meta: MetaTag[];
  seo?: PageSeo;
  body: string[];
  noscript?: string;
  /** Text of the "Skip to content" link targeting the app's `#wqf-main`. */
  skipLink?: string;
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

/** Canonical, `hreflang`, preview image, and JSON-LD tags (nothing without `siteUrl`). */
function renderSeoTags(seo: PageSeo | undefined, locale: string): string {
  if (seo === undefined) {
    return "";
  }
  const tags = [
    `<link rel="canonical" href="${escapeHtml(seo.canonical)}" />`,
    `<meta property="og:url" content="${escapeHtml(seo.canonical)}" />`,
    `<meta property="og:locale" content="${escapeHtml(locale.replace("-", "_"))}" />`,
    ...seo.alternates.map(
      (alternate) =>
        `<link rel="alternate" hreflang="${escapeHtml(alternate.hreflang)}" href="${escapeHtml(alternate.href)}" />`,
    ),
    ...(seo.image === undefined
      ? []
      : [
          `<meta property="og:image" content="${escapeHtml(seo.image)}" />`,
          `<meta name="twitter:image" content="${escapeHtml(seo.image)}" />`,
        ]),
    `<script type="application/ld+json">${embedJson(seo.jsonLd)}</script>`,
  ];
  return `\n${tags.map((tag) => `    ${tag}`).join("\n")}`;
}

function resolveThemeColors(
  theme: string,
  themeSeed: string | undefined,
): { light: string; dark: string } {
  if (theme === "default" && themeSeed !== undefined) {
    return generateM3SeedTokens(themeSeed)["--wqf-bg"];
  }
  if (theme === "vibrant") {
    return { light: "#fdf4ff", dark: "#1a0b1e" };
  }
  if (theme === "minimal" || theme === "classic") {
    return { light: "#f8fafc", dark: "#0b1120" };
  }
  return { light: "#eef3fb", dark: "#101319" };
}

function renderThemeColorMeta(
  colorScheme: string,
  colors: { light: string; dark: string },
): string {
  if (colorScheme === "light") {
    return `    <meta name="theme-color" content="${escapeHtml(colors.light)}" />`;
  }
  if (colorScheme === "dark") {
    return `    <meta name="theme-color" content="${escapeHtml(colors.dark)}" />`;
  }
  return [
    `    <meta name="theme-color" media="(prefers-color-scheme: light)" content="${escapeHtml(colors.light)}" />`,
    `    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="${escapeHtml(colors.dark)}" />`,
  ].join("\n");
}

function renderDocument(options: DocumentOptions): string {
  // Font preloads need `crossorigin` even on the same origin, or the browser
  // downloads the file twice.
  const preloads = (options.fontPreloads ?? []).map(
    (href) =>
      `    <link rel="preload" href="${escapeHtml(href)}" as="font" type="font/${href.endsWith(".woff") ? "woff" : "woff2"}" crossorigin />`,
  );
  const stylesheets = [
    ...preloads,
    ...options.stylesheets.map(
      (href) => `    <link rel="stylesheet" href="${escapeHtml(href)}" />`,
    ),
  ].join("\n");
  const seedStyle =
    options.seedCss === undefined
      ? ""
      : `\n    <style id="wqf-seed-theme">${options.seedCss}</style>`;
  const themeColorMeta = renderThemeColorMeta(options.colorScheme, options.themeColor);
  const liveReload =
    options.liveReload === true ? `\n    <script type="module">${LIVE_RELOAD_SCRIPT}</script>` : "";
  const noscript =
    options.noscript === undefined
      ? ""
      : `    <noscript class="wqf-noscript">${options.noscript}</noscript>\n`;
  const analytics = options.analyticsSnippet ?? "";
  const skipLink =
    options.skipLink === undefined
      ? ""
      : `    <a class="wqf-skip-link" href="#wqf-main">${escapeHtml(options.skipLink)}</a>\n`;
  return `<!doctype html>
<html lang="${escapeHtml(options.locale)}" dir="${localeDirection(options.locale)}" data-wqf-theme="${escapeHtml(options.theme)}" data-wqf-color-scheme="${escapeHtml(options.colorScheme)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(options.title)}</title>
    <meta name="description" content="${escapeHtml(options.description)}" />
${themeColorMeta}
${renderMetaTags(options.meta)}${renderSeoTags(options.seo, options.locale)}
    <link rel="icon" href="${escapeHtml(options.faviconHref)}" />
${stylesheets}${seedStyle}
  </head>
  <body>
${skipLink}${noscript}    ${options.body.join("\n    ")}${liveReload}
    ${analytics}
  </body>
</html>
`;
}

function sharingMeta(
  title: string,
  description: string,
  site: string,
  type: string,
  seo?: PageSeo,
): MetaTag[] {
  return [
    { attribute: "property", key: "og:title", content: title },
    { attribute: "property", key: "og:description", content: description },
    { attribute: "property", key: "og:type", content: type },
    { attribute: "property", key: "og:site_name", content: site },
    {
      attribute: "name",
      key: "twitter:card",
      content: seo?.image === undefined ? "summary" : "summary_large_image",
    },
  ];
}

function scriptTags(scripts: string[]): string[] {
  return scripts.map((src) => `<script type="module" src="${escapeHtml(src)}"></script>`);
}

function uiDataScript(site: SiteConfig): string {
  return `<script type="application/json" id="wqf-ui-data">${embedJson({
    locale: site.locale,
    messages: site.messages,
    // Keeps localStorage separate from other sites on the same origin.
    storageNamespace: site.basePath,
    // The service worker to register, or false to remove one an earlier build installed.
    serviceWorker: site.offline ? `${site.basePath}sw.js` : false,
  })}</script>`;
}

function footer(site: SiteConfig): string {
  const framework = site.footerLink
    ? `<a href="${FRAMEWORK_REPOSITORY}">web-quiz-framework</a>`
    : "web-quiz-framework";
  const attribution =
    site.footerText === undefined
      ? escapeHtml(message(site, "footer.builtWith", "Built with {framework} {version}")).replace(
          /\{(framework|version)\}/g,
          (_match, name: string) =>
            name === "framework" ? framework : escapeHtml(PACKAGE_VERSION),
        )
      : escapeHtml(site.footerText);
  const links = site.footerLinks
    .map((link) => {
      const catalogRelative = !/^(?:[a-z][a-z\d+.-]*:|\/|#|\?)/i.test(link.href);
      const href = catalogRelative
        ? new URL(link.href, `https://wqf.invalid${site.basePath}`).href.slice(
            "https://wqf.invalid".length,
          )
        : link.href;
      return `<a class="wqf-footer__link" href="${escapeHtml(href)}">${link.icon === undefined ? "" : (FOOTER_ICONS[link.icon] ?? "")}<span>${escapeHtml(link.label)}</span></a>`;
    })
    .join("");
  return `<footer class="wqf-footer"><p class="wqf-footer__text">${attribution}</p>${
    links === ""
      ? ""
      : `<nav class="wqf-footer__links" aria-label="${escapeHtml(message(site, "footer.links", "Footer"))}">${links}</nav>`
  }</footer>`;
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
    fontPreloads: options.fontPreloads,
    ...(site.theme === "default" && site.themeSeed !== undefined
      ? { seedCss: renderSeedThemeCss(site.themeSeed) }
      : {}),
    themeColor: resolveThemeColors(site.theme, site.themeSeed),
    faviconHref: options.faviconHref,
    meta: sharingMeta(site.title, site.description, site.title, "website", options.seo),
    seo: options.seo,
    noscript: `<h1>${escapeHtml(site.title)}</h1><p>${escapeHtml(site.description)}</p><ul>${noscriptQuizzes}</ul><p>${escapeHtml(
      message(site, "noscript.catalog", "Enable JavaScript to search and filter quizzes."),
    )}</p>`,
    skipLink: message(site, "common.skipToContent", "Skip to content"),
    analyticsSnippet: site.analyticsSnippet,
    liveReload: options.liveReload,
    body: [
      '<div id="wqf-root" class="wqf-root-mount"></div>',
      uiDataScript(site),
      `<script type="application/json" id="wqf-catalog-data">${embedJson(data)}</script>`,
      ...scriptTags(assets.scripts),
      footer(site),
    ],
  });
}

/**
 * The quiz as two blocks: the public part (`wqf-quiz-data`) and the answer key
 * (`wqf-quiz-key`), which the page joins at start-up. A protected build (v2)
 * leaves the key out.
 */
function quizDataScripts(quiz: CompiledQuiz): string[] {
  const split = splitCompiledQuiz(quiz);
  return [
    `<script type="application/json" id="wqf-quiz-data">${embedJson(split.quiz)}</script>`,
    `<script type="application/json" id="wqf-quiz-key">${embedJson(split.key)}</script>`,
  ];
}

/** Individual quiz page shell with the compiled quiz payload embedded. */
export function renderQuizPage(options: QuizPageOptions): string {
  const { site, quiz, assets } = options;
  const theme = quiz.settings.theme === "default" ? site.theme : quiz.settings.theme;
  const themeSeed = quiz.settings.themeSeed ?? site.themeSeed;
  const description = quiz.description !== "" ? quiz.description : site.description;
  return renderDocument({
    title: `${quiz.title} · ${site.title}`,
    description,
    theme,
    colorScheme: quiz.settings.colorScheme ?? site.colorScheme,
    locale: site.locale,
    stylesheets: assets.stylesheets,
    fontPreloads: options.fontPreloads,
    ...(theme === "default" && themeSeed !== undefined
      ? { seedCss: renderSeedThemeCss(themeSeed) }
      : {}),
    themeColor: resolveThemeColors(theme, themeSeed),
    faviconHref: options.faviconHref,
    meta: sharingMeta(quiz.title, description, site.title, "article", options.seo),
    seo: options.seo,
    noscript: `<h1>${escapeHtml(quiz.title)}</h1><p>${escapeHtml(description)}</p>${
      quiz.intro ?? ""
    }<p>${escapeHtml(
      message(
        site,
        "noscript.quiz",
        "This quiz requires JavaScript. Please enable it to continue.",
      ),
    )}</p>`,
    skipLink: message(site, "common.skipToContent", "Skip to content"),
    analyticsSnippet: site.analyticsSnippet,
    liveReload: options.liveReload,
    body: [
      '<div id="wqf-root" class="wqf-root-mount"></div>',
      uiDataScript(site),
      ...quizDataScripts(quiz),
      ...scriptTags(assets.scripts),
      footer(site),
    ],
  });
}
