import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import type { Diagnostic } from "../parsers/diagnostics";
import { FONT_ROLES, type SiteConfig } from "../schema";
import { BASE_PATH_MESSAGE, BASE_PATH_PATTERN } from "../schema/config";
import { installClientAssets, readManifest } from "./client-assets";
import { compileQuizzes, type BuildCache, type CompiledQuizEntry } from "./compile";
import {
  discoverQuizFiles,
  loadQuizzes,
  readQuizCustomCss,
  readQuizSocialImages,
  uniqueBySlug,
  type LoadedQuiz,
} from "./discover";
import { emitSite } from "./emit";
import { checkExternalResources } from "./external";
import { BUILD_MARKER, normalizeBasePath, unsafeOutDirReason } from "./paths";
import { resolveMessages } from "./locales";
import { writeServiceWorker } from "./service-worker";
import { loadConfig, readSiteFiles } from "./site-config";

export { normalizeBasePath } from "./paths";
export { createBuildCache, type BuildCache } from "./compile";

export interface BuildOptions {
  cwd?: string;
  configPath?: string;
  outDir?: string;
  basePath?: string;
  liveReload?: boolean;
  /** Reuse compiled quizzes and the client bundle across builds (`wqf dev`). */
  cache?: BuildCache;
  /** Allow files from any other site, whatever `externalResources` says (`--allow-external-resources`). */
  allowExternalResources?: boolean;
}

export interface BuildResult {
  ok: boolean;
  outDir: string;
  quizzes: number;
  diagnostics: Diagnostic[];
  /** Resolved quizzes directory (set on success). */
  quizzesDir?: string;
}

const hasErrors = (diagnostics: readonly Diagnostic[]): boolean =>
  diagnostics.some((diagnostic) => diagnostic.severity === "error");

/** What {@link checkSite} found; `site` is set when the site is ready to emit. */
export interface SiteCheck extends BuildResult {
  site?: CheckedSite;
}

interface CheckedSite {
  config: SiteConfig;
  basePath: string;
  quizzesDir: string;
  siteFiles: ReturnType<typeof readSiteFiles>;
  compiled: CompiledQuizEntry[];
  quizCustomCss: ReturnType<typeof readQuizCustomCss>;
  quizSocialImages: ReturnType<typeof readQuizSocialImages>;
}

/**
 * Everything the build checks before it writes anything: the config, every
 * quiz (schema, media, per-quiz CSS), external resources, and the output
 * folder. `wqf validate` without paths runs this; `buildSite` runs it first.
 */
export async function checkSite(options: BuildOptions = {}): Promise<SiteCheck> {
  const cwd = options.cwd ?? process.cwd();
  const diagnostics: Diagnostic[] = [];
  const configDir = dirname(resolve(cwd, options.configPath ?? "quiz.config.json"));
  const config = loadConfig(options.configPath, cwd, diagnostics);
  const outDir =
    options.outDir !== undefined ? resolve(cwd, options.outDir) : resolve(configDir, config.outDir);
  if (options.basePath !== undefined && !BASE_PATH_PATTERN.test(options.basePath)) {
    // The config's basePath is checked by its schema; this is --base.
    diagnostics.push({
      severity: "error",
      code: "E_INVALID_BASE_PATH",
      message: BASE_PATH_MESSAGE.replace(/^basePath/, "--base"),
    });
    return { ok: false, outDir, quizzes: 0, diagnostics };
  }
  const basePath = normalizeBasePath(options.basePath ?? config.basePath);
  const siteFiles = readSiteFiles(config, configDir, diagnostics);

  const quizzesDir = resolve(configDir, config.quizzesDir);
  if (!existsSync(quizzesDir)) {
    diagnostics.push({
      severity: "error",
      code: "E_QUIZZES_DIR_NOT_FOUND",
      message: `Quizzes directory not found: ${quizzesDir}`,
      file: quizzesDir,
    });
    return { ok: false, outDir, quizzes: 0, diagnostics };
  }

  const outDirProblem = unsafeOutDirReason(outDir, [cwd, configDir, quizzesDir]);
  if (outDirProblem !== undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_UNSAFE_OUT_DIR",
      message: `Refusing to use ${outDir} as the output directory: ${outDirProblem}. The build deletes and recreates it.`,
      file: outDir,
    });
    return { ok: false, outDir, quizzes: 0, diagnostics };
  }

  const files = discoverQuizFiles(quizzesDir, diagnostics);
  const loaded = uniqueBySlug(loadQuizzes(files, cwd, diagnostics), cwd, diagnostics);
  const quizCustomCss = readQuizCustomCss(loaded, cwd, quizzesDir, diagnostics);
  const quizSocialImages = readQuizSocialImages(loaded, cwd, quizzesDir, diagnostics);
  const compiled = await compileQuizzes(loaded, cwd, quizzesDir, diagnostics, options.cache);
  const remote = checkExternalResources(
    {
      policy: options.allowExternalResources === true ? true : config.externalResources,
      cwd,
      configPath: resolve(cwd, options.configPath ?? "quiz.config.json"),
      quizzes: compiled,
      stylesheets: [...siteFiles.customCss, ...[...quizCustomCss.values()].flat()],
      fontStylesheets: FONT_ROLES.flatMap((role) => siteFiles.fonts[role]?.stylesheet ?? []),
    },
    diagnostics,
  );
  if (config.offline && remote.length > 0) {
    diagnostics.push({
      severity: "warning",
      code: "W_EXTERNAL_OFFLINE",
      message: `offline is on, but ${remote.length} file(s) come from other sites and will not load offline (first: ${remote[0]})`,
    });
  }
  checkQuizFilters(config, compiled, cwd, diagnostics);
  warnUnusedThemeSeeds(
    config,
    compiled,
    cwd,
    relative(cwd, resolve(cwd, options.configPath ?? "quiz.config.json")),
    diagnostics,
  );
  warnSocialImagesWithoutSiteUrl(
    config,
    loaded,
    cwd,
    relative(cwd, resolve(cwd, options.configPath ?? "quiz.config.json")),
    diagnostics,
  );

  if (hasErrors(diagnostics)) {
    return { ok: false, outDir, quizzes: compiled.length, diagnostics };
  }
  return {
    ok: true,
    outDir,
    quizzes: compiled.length,
    diagnostics,
    quizzesDir,
    site: { config, basePath, quizzesDir, siteFiles, compiled, quizCustomCss, quizSocialImages },
  };
}

/**
 * Each quiz's `filters` must use keys declared in `catalogFilters`, and the
 * declared values when the filter lists them, so a typo ("Seven", "grde")
 * fails the build instead of adding a stray dropdown entry.
 */
function checkQuizFilters(
  config: SiteConfig,
  compiled: readonly CompiledQuizEntry[],
  cwd: string,
  diagnostics: Diagnostic[],
): void {
  const declared = new Map(config.catalogFilters.map((filter) => [filter.key, filter]));
  const declaredKeys = [...declared.keys()].join(", ");
  for (const entry of compiled) {
    const file = relative(cwd, entry.file) || entry.file;
    for (const [key, values] of Object.entries(entry.quiz.filters ?? {})) {
      const filter = declared.get(key);
      if (filter === undefined) {
        diagnostics.push({
          severity: "error",
          code: "E_UNKNOWN_FILTER",
          message:
            declaredKeys === ""
              ? `Filter "${key}" isn't declared: add it to "catalogFilters" in quiz.config.json`
              : `Filter "${key}" isn't declared in "catalogFilters" in quiz.config.json (declared: ${declaredKeys})`,
          file,
          path: `filters.${key}`,
        });
        continue;
      }
      if (filter.values === undefined) {
        continue;
      }
      for (const value of values) {
        if (!filter.values.includes(value)) {
          diagnostics.push({
            severity: "error",
            code: "E_UNKNOWN_FILTER_VALUE",
            message: `"${value}" isn't a value of filter "${key}" (allowed: ${filter.values.join(", ")})`,
            file,
            path: `filters.${key}`,
          });
        }
      }
    }
  }
}

/**
 * `themeSeed` only colors the `default` theme. Warn when a seed is set where
 * the theme in effect is another one, so it doesn't silently do nothing.
 */
function warnUnusedThemeSeeds(
  config: SiteConfig,
  compiled: readonly CompiledQuizEntry[],
  cwd: string,
  configFile: string,
  diagnostics: Diagnostic[],
): void {
  if (config.themeSeed !== undefined && config.theme !== "default") {
    diagnostics.push({
      severity: "warning",
      code: "W_THEME_SEED_UNUSED",
      message: `themeSeed is set, but only the "default" theme uses it and the site theme is "${config.theme}"`,
      file: configFile,
    });
  }
  for (const entry of compiled) {
    const { theme, themeSeed } = entry.compiled.settings;
    const effective = theme === "default" ? config.theme : theme;
    if (themeSeed !== undefined && effective !== "default") {
      diagnostics.push({
        severity: "warning",
        code: "W_THEME_SEED_UNUSED",
        message: `settings.themeSeed is set, but only the "default" theme uses it and this quiz uses "${effective}"`,
        file: relative(cwd, entry.file) || entry.file,
      });
    }
  }
}

/** a social image without `siteUrl` emits no og tags, warn once per file that sets one. */
function warnSocialImagesWithoutSiteUrl(
  config: SiteConfig,
  loaded: readonly LoadedQuiz[],
  cwd: string,
  configFile: string,
  diagnostics: Diagnostic[],
): void {
  if (config.siteUrl !== undefined) {
    return;
  }
  if (config.socialImage !== undefined) {
    diagnostics.push({
      severity: "warning",
      code: "W_SOCIAL_IMAGE_NO_SITE_URL",
      message: `socialImage needs siteUrl; no og tags will be written until it is set.`,
      file: configFile,
      path: "socialImage",
    });
  }
  for (const entry of loaded) {
    if (entry.quiz.socialImage === undefined) {
      continue;
    }
    diagnostics.push({
      severity: "warning",
      code: "W_SOCIAL_IMAGE_NO_SITE_URL",
      message: "socialImage needs siteUrl; no og tags will be written until it is set.",
      file: relative(cwd, entry.file) || entry.file,
      path: "socialImage",
    });
  }
}

/**
 * Runs the full pipeline: config → discovery → parse/validate → rich content
 * compile → client bundles → static catalog + quiz pages + media + KaTeX.
 * Nothing in `outDir` is touched until every quiz has compiled cleanly.
 */
export async function buildSite(options: BuildOptions = {}): Promise<BuildResult> {
  const check = await checkSite(options);
  if (check.site === undefined) {
    return {
      ok: false,
      outDir: check.outDir,
      quizzes: check.quizzes,
      diagnostics: check.diagnostics,
    };
  }
  const { outDir, diagnostics } = check;
  const { config, basePath, quizzesDir, siteFiles, compiled, quizCustomCss, quizSocialImages } =
    check.site;

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, BUILD_MARKER), "Generated by web-quiz-framework; safe to delete.\n");

  try {
    if (!(await installClientAssets(outDir, basePath, options.cache))) {
      diagnostics.push({
        severity: "error",
        code: "E_CLIENT_ASSETS_NOT_FOUND",
        message: "No client source or prebuilt client assets were found in the package.",
      });
      return { ok: false, outDir, quizzes: compiled.length, diagnostics };
    }
  } catch (error) {
    diagnostics.push({
      severity: "error",
      code: "E_CLIENT_BUILD",
      message: `Client bundle build failed: ${error instanceof Error ? error.message : String(error)}`,
    });
    return { ok: false, outDir, quizzes: compiled.length, diagnostics };
  }

  const manifest = readManifest(outDir);
  if (manifest === undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_MANIFEST_NOT_FOUND",
      message: `Vite manifest not found in ${join(outDir, "assets", ".vite")}`,
    });
    return { ok: false, outDir, quizzes: compiled.length, diagnostics };
  }

  emitSite({
    outDir,
    basePath,
    site: {
      ...config,
      basePath,
      messages: resolveMessages(config.locale, config.messages),
      offline: config.offline && options.liveReload !== true,
    },
    manifest,
    compiled,
    siteFiles,
    quizCustomCss,
    quizSocialImages,
    liveReload: options.liveReload,
  });
  // Last, so the precache list covers every emitted file. Dev builds never
  // install one (it would serve stale pages between live reloads).
  if (config.offline && options.liveReload !== true) {
    writeServiceWorker(outDir, basePath);
  }

  return { ok: true, outDir, quizzes: compiled.length, diagnostics, quizzesDir };
}
