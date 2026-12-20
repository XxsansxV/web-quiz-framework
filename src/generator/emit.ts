import { copyFileSync, cpSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { MediaAsset } from "../content";
import type { SiteConfig } from "../schema";
import { pageAssets, type Manifest } from "./client-assets";
import { containsKatex, type CompiledQuizEntry } from "./compile";
import type { CssSource } from "./external";
import { emitFonts, themeFontRoles } from "./fonts";
import { withBase } from "./paths";
import { pageSeo, writeSeoFiles, type SeoOptions } from "./seo";
import type { SiteFile, SiteFiles } from "./site-config";
import {
  renderCatalogPage,
  renderQuizPage,
  type CatalogData,
  type CatalogFilterData,
  type CatalogQuizEntry,
} from "./templates";

/** Inline fallback favicon so pages never 404 on /favicon.ico. */
const DEFAULT_FAVICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#2563eb"/><path d="M16 34l10 10 22-24" fill="none" stroke="#fff" stroke-width="8"/></svg>',
  );

function copyKatexAssets(outDir: string): void {
  const require = createRequire(import.meta.url);
  const katexDist = dirname(require.resolve("katex"));
  const target = join(outDir, "assets", "katex");
  mkdirSync(target, { recursive: true });
  copyFileSync(join(katexDist, "katex.min.css"), join(target, "katex.min.css"));
  cpSync(join(katexDist, "fonts"), join(target, "fonts"), { recursive: true });
}

function copyMediaAssets(outDir: string, assets: readonly MediaAsset[]): void {
  for (const asset of assets) {
    const target = join(outDir, asset.targetPath);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(asset.sourcePath, target);
  }
}

function toCatalogEntry(entry: CompiledQuizEntry, includeSources: boolean): CatalogQuizEntry {
  return {
    slug: entry.slug,
    title: entry.compiled.title,
    description: entry.compiled.description,
    ...(entry.compiled.lang === undefined ? {} : { lang: entry.compiled.lang }),
    cover: entry.compiled.cover,
    category: entry.compiled.category,
    difficulty: entry.compiled.difficulty,
    tags: entry.compiled.tags,
    ...(entry.quiz.filters === undefined || Object.keys(entry.quiz.filters).length === 0
      ? {}
      : { filters: entry.quiz.filters }),
    estimatedMinutes: entry.compiled.estimatedMinutes,
    questionCount: entry.compiled.questions.length,
    ...(includeSources ? { source: { format: entry.format, text: entry.source } } : {}),
  };
}

/** Sorts "2" before "10", and text alphabetically. */
const NATURAL_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * The custom filters for the catalog: each declared filter with the values
 * quizzes use, in the declared order (or sorted naturally when the config
 * lists none). Filters no quiz uses are left out, like empty built-ins.
 */
function catalogFilters(
  site: SiteConfig,
  compiled: readonly CompiledQuizEntry[],
): { filters?: CatalogFilterData[] } {
  const filters = site.catalogFilters.flatMap((filter): CatalogFilterData[] => {
    const used = new Set(compiled.flatMap((entry) => entry.quiz.filters?.[filter.key] ?? []));
    const values =
      filter.values === undefined
        ? [...used].sort(NATURAL_ORDER.compare)
        : filter.values.filter((value) => used.has(value));
    return values.length === 0 ? [] : [{ key: filter.key, label: filter.label, values }];
  });
  return filters.length === 0 ? {} : { filters };
}

/** `@layer wqf-overrides { ... }` around author CSS. */
function overridesLayer(files: readonly CssSource[]): string {
  return `@layer wqf-overrides {\n${files.map((file) => file.content.trimEnd()).join("\n")}\n}\n`;
}

export interface EmitSiteOptions {
  outDir: string;
  basePath: string;
  /** The site config as the templates see it (base path and resolved messages applied). */
  site: SiteConfig;
  manifest: Manifest;
  compiled: readonly CompiledQuizEntry[];
  siteFiles: SiteFiles;
  quizCustomCss: ReadonlyMap<string, readonly CssSource[]>;
  /** Each quiz's own social image, keyed by quiz file. */
  quizSocialImages?: ReadonlyMap<string, SiteFile>;
  liveReload?: boolean;
}

/**
 * Writes everything after the client bundles: hashed site assets (fonts,
 * custom CSS, favicon, logo), KaTeX and media files, `data/catalog.json`, the
 * catalog page, and one page per quiz.
 */
export function emitSite({
  outDir,
  basePath,
  site,
  manifest,
  compiled,
  siteFiles,
  quizCustomCss,
  quizSocialImages,
  liveReload,
}: EmitSiteOptions): void {
  const emitAsset = (content: string | Buffer, name: string, extension: string): string => {
    const hash = createHash("sha256").update(content).digest("hex").slice(0, 8);
    const fileName = `${name}-${hash}${extension}`;
    writeFileSync(join(outDir, "assets", fileName), content);
    return withBase(basePath, `assets/${fileName}`);
  };

  // The default and vibrant themes use the bundled Google Sans Flex (headings)
  // and Roboto Flex (text) unless the site's `fonts` replaces them.
  const themes = new Set([
    site.theme,
    ...compiled.map((entry) =>
      entry.compiled.settings.theme === "default" ? site.theme : entry.compiled.settings.theme,
    ),
  ]);
  const fonts = emitFonts(
    outDir,
    basePath,
    siteFiles.fonts,
    themes.has("default") || themes.has("vibrant") ? themeFontRoles(siteFiles.fonts) : [],
  );
  // Fonts first, so the site's customCss can still change the font tokens.
  const siteStylesheets = [
    ...fonts.remoteStylesheets,
    ...(fonts.stylesheet === undefined ? [] : [fonts.stylesheet]),
  ];
  const customStylesheet =
    siteFiles.customCss.length === 0
      ? undefined
      : emitAsset(overridesLayer(siteFiles.customCss), "wqf-custom", ".css");
  const faviconHref =
    siteFiles.favicon === undefined
      ? DEFAULT_FAVICON
      : emitAsset(siteFiles.favicon.content, "favicon", siteFiles.favicon.extension);
  const logoHref =
    siteFiles.logo === undefined
      ? undefined
      : emitAsset(siteFiles.logo.content, "logo", siteFiles.logo.extension);

  const socialImageHref =
    siteFiles.socialImage === undefined
      ? undefined
      : emitAsset(siteFiles.socialImage.content, "social", siteFiles.socialImage.extension);
  const seoOptions: SeoOptions | undefined =
    site.siteUrl === undefined || liveReload === true
      ? undefined
      : {
          siteUrl: site.siteUrl,
          basePath,
          site,
          ...(socialImageHref === undefined ? {} : { imageHref: socialImageHref }),
        };

  // Only ship KaTeX's CSS and fonts when a quiz actually compiled math.
  if (compiled.some((entry) => containsKatex(entry.compiled))) {
    copyKatexAssets(outDir);
  }
  for (const entry of compiled) {
    copyMediaAssets(outDir, entry.assets);
  }

  const catalogStylesheets = [
    ...siteStylesheets,
    ...(customStylesheet === undefined ? [] : [customStylesheet]),
  ];

  const catalogData: CatalogData = {
    title: site.title,
    description: site.description,
    ...(logoHref === undefined ? {} : { logo: logoHref }),
    ...(site.catalogProgress === false ? {} : { progress: site.catalogProgress }),
    ...catalogFilters(site, compiled),
    quizzes: compiled
      .map((entry) => toCatalogEntry(entry, site.includeSources))
      .sort((a, b) => a.title.localeCompare(b.title)),
  };
  mkdirSync(join(outDir, "data"), { recursive: true });
  writeFileSync(
    join(outDir, "data", "catalog.json"),
    `${JSON.stringify(catalogData, null, 2)}\n`,
    "utf8",
  );

  writeFileSync(
    join(outDir, "index.html"),
    renderCatalogPage({
      site,
      data: catalogData,
      assets: pageAssets(manifest, basePath, "catalog", catalogStylesheets),
      fontPreloads: fonts.preloads,
      faviconHref,
      ...(seoOptions === undefined
        ? {}
        : {
            seo: pageSeo(seoOptions, {
              path: "",
              title: site.title,
              description: site.description,
              kind: "catalog",
            }),
          }),
      liveReload,
    }),
    "utf8",
  );

  const katexStylesheet = withBase(basePath, "assets/katex/katex.min.css");
  for (const entry of compiled) {
    const stylesheets: string[] = [];
    if (containsKatex(entry.compiled)) {
      stylesheets.push(katexStylesheet);
    }
    stylesheets.push(...siteStylesheets);
    if (customStylesheet !== undefined) {
      stylesheets.push(customStylesheet);
    }
    const quizCustom = quizCustomCss.get(entry.file);
    if (quizCustom !== undefined) {
      stylesheets.push(emitAsset(overridesLayer(quizCustom), "wqf-quiz-custom", ".css"));
    }
    const quizSocialImage = quizSocialImages?.get(entry.file);
    const quizImageHref =
      quizSocialImage === undefined
        ? undefined
        : emitAsset(quizSocialImage.content, "social", quizSocialImage.extension);
    const quizDir = join(outDir, "quizzes", entry.slug);
    mkdirSync(quizDir, { recursive: true });
    writeFileSync(
      join(quizDir, "index.html"),
      renderQuizPage({
        site,
        quiz: entry.compiled,
        assets: pageAssets(manifest, basePath, "quiz", stylesheets),
        fontPreloads: fonts.preloads,
        faviconHref,
        ...(seoOptions === undefined
          ? {}
          : {
              seo: pageSeo(seoOptions, {
                path: `quizzes/${entry.slug}/`,
                title: entry.compiled.title,
                description:
                  entry.compiled.description === "" ? site.description : entry.compiled.description,
                kind: "quiz",
                imageHref: quizImageHref,
              }),
            }),
        liveReload,
      }),
      "utf8",
    );
  }

  if (seoOptions !== undefined) {
    writeSeoFiles(outDir, seoOptions, ["", ...compiled.map((entry) => `quizzes/${entry.slug}/`)]);
  }
}
