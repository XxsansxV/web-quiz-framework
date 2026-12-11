import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, extname, join, parse, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build as viteBuild } from "vite";
import { compileQuiz, isInsideDirectory, type MediaAsset } from "../content";
import { issueToDiagnostic } from "../parsers/schema-diagnostics";
import type { Diagnostic } from "../parsers/diagnostics";
import { parseQuizJson } from "../parsers/json";
import { parseQuizMarkdown } from "../parsers/markdown";
import {
  resolveQuizSlug,
  SiteConfigSchema,
  type CompiledQuiz,
  type QuizDocument,
  type SiteConfig,
} from "../schema";
import {
  renderCatalogPage,
  renderQuizPage,
  type CatalogData,
  type CatalogQuizEntry,
  type PageAssets,
} from "./templates";

export interface BuildOptions {
  cwd?: string;
  configPath?: string;
  outDir?: string;
  basePath?: string;
  liveReload?: boolean;
}

export interface BuildResult {
  ok: boolean;
  outDir: string;
  quizzes: number;
  diagnostics: Diagnostic[];
  /** Resolved quizzes directory (set on success). */
  quizzesDir?: string;
}

interface ManifestChunk {
  file: string;
  css?: string[];
  imports?: string[];
  isEntry?: boolean;
  src?: string;
}

type Manifest = Record<string, ManifestChunk>;

interface LoadedQuiz {
  file: string;
  quiz: QuizDocument;
  slug: string;
  source: string;
  format: "json" | "md";
}

interface CompiledQuizEntry extends LoadedQuiz {
  compiled: CompiledQuiz;
  assets: MediaAsset[];
}

/** Normalizes a base path to a leading and trailing slash (`/` or `/repo/`). */
export function normalizeBasePath(basePath: string): string {
  const trimmed = basePath.trim();
  if (trimmed === "" || trimmed === "/") {
    return "/";
  }
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}/`;
}

function withBase(basePath: string, path: string): string {
  return `${normalizeBasePath(basePath)}${path.replace(/^\/+/, "")}`;
}

function toPathList(value: string | string[] | undefined): string[] {
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

/** Inline fallback favicon so pages never 404 on /favicon.ico. */
const DEFAULT_FAVICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#2563eb"/><path d="M16 34l10 10 22-24" fill="none" stroke="#fff" stroke-width="8"/></svg>',
  );

/** Whether any compiled HTML string contains KaTeX output. */
function containsKatex(value: unknown): boolean {
  if (typeof value === "string") {
    return value.includes('class="katex');
  }
  if (Array.isArray(value)) {
    return value.some(containsKatex);
  }
  if (value !== null && typeof value === "object") {
    return Object.values(value).some(containsKatex);
  }
  return false;
}

function loadConfig(
  configPath: string | undefined,
  cwd: string,
  diagnostics: Diagnostic[],
): SiteConfig {
  const resolved = resolve(cwd, configPath ?? "quiz.config.json");
  let raw: unknown = {};
  if (existsSync(resolved)) {
    try {
      raw = JSON.parse(readFileSync(resolved, "utf8")) as unknown;
    } catch (error) {
      diagnostics.push({
        severity: "error",
        code: "E_CONFIG_SYNTAX",
        message: `Invalid JSON in config: ${error instanceof Error ? error.message : String(error)}`,
        file: resolved,
      });
      return SiteConfigSchema.parse({});
    }
  } else if (configPath !== undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_CONFIG_NOT_FOUND",
      message: `Config file not found: ${resolved}`,
      file: resolved,
    });
    return SiteConfigSchema.parse({});
  }

  const parsed = SiteConfigSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      diagnostics.push(issueToDiagnostic(issue, { file: resolved }));
    }
    return SiteConfigSchema.parse({});
  }
  return parsed.data;
}

/** Recursively finds `.json`/`.md` quizzes, ignoring `_`-prefixed files and `assets/`. */
function discoverQuizFiles(directory: string, diagnostics: Diagnostic[]): string[] {
  const files: string[] = [];
  const walk = (dir: string): void => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      diagnostics.push({
        severity: "error",
        code: "E_DIRECTORY_READ",
        message: `Could not read directory: ${error instanceof Error ? error.message : String(error)}`,
        file: dir,
      });
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith("_") || entry.name.startsWith(".")) {
        continue;
      }
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "assets") {
          walk(fullPath);
        }
      } else if (entry.isFile()) {
        const extension = extname(entry.name).toLowerCase();
        if (extension === ".json" || extension === ".md") {
          files.push(fullPath);
        }
      }
    }
  };
  walk(directory);
  return files;
}

function loadQuizzes(
  files: readonly string[],
  cwd: string,
  diagnostics: Diagnostic[],
): LoadedQuiz[] {
  const loaded: LoadedQuiz[] = [];
  for (const file of files) {
    const displayPath = relative(cwd, file) || file;
    let source: string;
    try {
      source = readFileSync(file, "utf8");
    } catch (error) {
      diagnostics.push({
        severity: "error",
        code: "E_FILE_READ",
        message: `Could not read file: ${error instanceof Error ? error.message : String(error)}`,
        file: displayPath,
      });
      continue;
    }
    const result =
      extname(file).toLowerCase() === ".md"
        ? parseQuizMarkdown(source, { file: displayPath })
        : parseQuizJson(source, { file: displayPath });
    if (!result.ok) {
      diagnostics.push(...result.diagnostics);
      continue;
    }
    loaded.push({
      file,
      quiz: result.quiz,
      slug: resolveQuizSlug(result.quiz),
      source,
      format: extname(file).toLowerCase() === ".md" ? "md" : "json",
    });
  }
  return loaded;
}

function uniqueBySlug(
  quizzes: readonly LoadedQuiz[],
  cwd: string,
  diagnostics: Diagnostic[],
): LoadedQuiz[] {
  const seen = new Map<string, string>();
  const unique: LoadedQuiz[] = [];
  for (const quiz of quizzes) {
    const existing = seen.get(quiz.slug);
    if (existing !== undefined) {
      diagnostics.push({
        severity: "error",
        code: "E_DUPLICATE_SLUG",
        message: `Duplicate quiz slug "${quiz.slug}" in ${relative(cwd, existing)} and ${relative(cwd, quiz.file)}`,
        file: relative(cwd, quiz.file),
      });
      continue;
    }
    seen.set(quiz.slug, quiz.file);
    unique.push(quiz);
  }
  return unique;
}

/** Written into every output directory so later builds know it is safe to replace. */
const BUILD_MARKER = ".wqf-build";

/**
 * Why `outDir` must not be deleted, or `undefined` when it is safe: it must not
 * be the filesystem root or home directory, must not contain the project, and
 * if it already has files they must come from an earlier build.
 */
function unsafeOutDirReason(outDir: string, protectedDirs: readonly string[]): string | undefined {
  if (outDir === parse(outDir).root) {
    return "it is the filesystem root";
  }
  if (outDir === resolve(homedir())) {
    return "it is your home directory";
  }
  for (const dir of protectedDirs) {
    if (isInsideDirectory(outDir, dir)) {
      return `it contains ${dir}`;
    }
  }
  if (!existsSync(outDir)) {
    return undefined;
  }
  const entries = readdirSync(outDir);
  const previousBuild =
    entries.includes(BUILD_MARKER) ||
    (entries.includes("index.html") && entries.includes("assets"));
  if (entries.length > 0 && !previousBuild) {
    return "it is not empty and was not created by wqf build";
  }
  return undefined;
}

async function compileQuizzes(
  quizzes: readonly LoadedQuiz[],
  cwd: string,
  quizzesDir: string,
  diagnostics: Diagnostic[],
): Promise<CompiledQuizEntry[]> {
  const compiled: CompiledQuizEntry[] = [];
  for (const entry of quizzes) {
    const displayPath = relative(cwd, entry.file) || entry.file;
    try {
      const result = await compileQuiz(entry.quiz, {
        quizSlug: entry.slug,
        sourceDir: dirname(entry.file),
        assetRoot: quizzesDir,
      });
      for (const issue of result.issues) {
        diagnostics.push({
          severity: issue.severity ?? "error",
          code: issue.code,
          message: issue.message,
          file: displayPath,
          path: issue.path,
        });
      }
      compiled.push({ ...entry, compiled: result.quiz, assets: result.assets });
    } catch (error) {
      diagnostics.push({
        severity: "error",
        code: "E_RICH_CONTENT",
        message: `Failed to compile rich content: ${error instanceof Error ? error.message : String(error)}`,
        file: displayPath,
      });
    }
  }
  return compiled;
}

function findManifestEntry(
  manifest: Manifest,
  name: string,
): { key: string; chunk: ManifestChunk } | undefined {
  for (const [key, chunk] of Object.entries(manifest)) {
    if (
      chunk.isEntry === true &&
      (key === name ||
        key.endsWith(`/${name}.tsx`) ||
        key.endsWith(`/${name}.ts`) ||
        key.endsWith(`/${name}.js`))
    ) {
      return { key, chunk };
    }
  }
  return undefined;
}

/** Collects CSS from an entry and every chunk it imports (Vite may hoist shared CSS). */
function collectCss(manifest: Manifest, key: string, seen = new Set<string>()): string[] {
  if (seen.has(key)) {
    return [];
  }
  seen.add(key);
  const chunk = manifest[key];
  if (chunk === undefined) {
    return [];
  }
  return [
    ...(chunk.css ?? []),
    ...(chunk.imports ?? []).flatMap((importKey) => collectCss(manifest, importKey, seen)),
  ];
}

function pageAssets(
  manifest: Manifest,
  basePath: string,
  entryName: string,
  extraStylesheets: readonly string[] = [],
): PageAssets {
  const entry = findManifestEntry(manifest, entryName);
  const css = entry === undefined ? [] : [...new Set(collectCss(manifest, entry.key))];
  return {
    scripts: entry === undefined ? [] : [withBase(basePath, `assets/${entry.chunk.file}`)],
    stylesheets: [
      ...css.map((stylesheet) => withBase(basePath, `assets/${stylesheet}`)),
      ...extraStylesheets,
    ],
  };
}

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
    category: entry.compiled.category,
    difficulty: entry.compiled.difficulty,
    tags: entry.compiled.tags,
    estimatedMinutes: entry.compiled.estimatedMinutes,
    questionCount: entry.compiled.questions.length,
    ...(includeSources ? { source: { format: entry.format, text: entry.source } } : {}),
  };
}

async function buildClientBundles(
  frameworkRoot: string,
  outDir: string,
  basePath: string,
): Promise<void> {
  await viteBuild({
    configFile: false,
    root: frameworkRoot,
    base: normalizeBasePath(basePath),
    logLevel: "silent",
    build: {
      outDir: join(outDir, "assets"),
      emptyOutDir: true,
      manifest: true,
      assetsDir: ".",
      rollupOptions: {
        input: {
          catalog: join(frameworkRoot, "src/client/entries/catalog.tsx"),
          quiz: join(frameworkRoot, "src/client/entries/quiz.tsx"),
        },
      },
    },
  });
}

/**
 * Runs the full pipeline: config → discovery → parse/validate → rich content
 * compile → Vite client bundles → static catalog + quiz pages + media + KaTeX.
 */
export async function buildSite(options: BuildOptions = {}): Promise<BuildResult> {
  const cwd = options.cwd ?? process.cwd();
  const diagnostics: Diagnostic[] = [];
  const configDir = dirname(resolve(cwd, options.configPath ?? "quiz.config.json"));
  const config = loadConfig(options.configPath, cwd, diagnostics);
  const outDir =
    options.outDir !== undefined ? resolve(cwd, options.outDir) : resolve(configDir, config.outDir);
  const basePath = normalizeBasePath(options.basePath ?? config.basePath);

  const customCssContents: string[] = [];
  for (const customCssFile of toPathList(config.customCss)) {
    const customCssPath = resolve(configDir, customCssFile);
    if (extname(customCssPath).toLowerCase() !== ".css") {
      diagnostics.push({
        severity: "error",
        code: "E_CUSTOM_CSS_TYPE",
        message: `customCss must be a .css file: ${customCssPath}`,
        file: customCssPath,
      });
      continue;
    }
    if (!existsSync(customCssPath)) {
      diagnostics.push({
        severity: "error",
        code: "E_CUSTOM_CSS_NOT_FOUND",
        message: `customCss file not found: ${customCssPath}`,
        file: customCssPath,
      });
      continue;
    }
    try {
      customCssContents.push(readFileSync(customCssPath, "utf8"));
    } catch (error) {
      diagnostics.push({
        severity: "error",
        code: "E_CUSTOM_CSS_READ",
        message: `Could not read customCss: ${error instanceof Error ? error.message : String(error)}`,
        file: customCssPath,
      });
    }
  }

  let favicon: { content: Buffer; extension: string } | undefined;
  if (config.favicon !== undefined) {
    const faviconPath = resolve(configDir, config.favicon);
    if (!existsSync(faviconPath)) {
      diagnostics.push({
        severity: "error",
        code: "E_FAVICON_NOT_FOUND",
        message: `favicon file not found: ${faviconPath}`,
        file: faviconPath,
      });
    } else {
      try {
        favicon = { content: readFileSync(faviconPath), extension: extname(faviconPath) };
      } catch (error) {
        diagnostics.push({
          severity: "error",
          code: "E_FAVICON_READ",
          message: `Could not read favicon: ${error instanceof Error ? error.message : String(error)}`,
          file: faviconPath,
        });
      }
    }
  }

  let logo: { content: Buffer; extension: string } | undefined;
  if (config.logo !== undefined) {
    const logoPath = resolve(configDir, config.logo);
    if (!existsSync(logoPath)) {
      diagnostics.push({
        severity: "error",
        code: "E_LOGO_NOT_FOUND",
        message: `logo file not found: ${logoPath}`,
        file: logoPath,
      });
    } else {
      try {
        logo = { content: readFileSync(logoPath), extension: extname(logoPath) };
      } catch (error) {
        diagnostics.push({
          severity: "error",
          code: "E_LOGO_READ",
          message: `Could not read logo: ${error instanceof Error ? error.message : String(error)}`,
          file: logoPath,
        });
      }
    }
  }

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

  const quizCustomCss = new Map<string, string[]>();
  for (const entry of loaded) {
    const cssFiles = toPathList(entry.quiz.customCss);
    if (cssFiles.length === 0) {
      continue;
    }
    const displayPath = relative(cwd, entry.file) || entry.file;
    const contents: string[] = [];
    for (const cssFile of cssFiles) {
      const quizCssPath = resolve(dirname(entry.file), cssFile);
      if (extname(quizCssPath).toLowerCase() !== ".css") {
        diagnostics.push({
          severity: "error",
          code: "E_QUIZ_CUSTOM_CSS_TYPE",
          message: `Per-quiz customCss must be a .css file: ${cssFile}`,
          file: displayPath,
        });
        continue;
      }
      if (!isInsideDirectory(quizzesDir, quizCssPath)) {
        diagnostics.push({
          severity: "error",
          code: "E_QUIZ_CUSTOM_CSS_OUTSIDE_ROOT",
          message: `Per-quiz customCss "${cssFile}" points outside the quizzes directory (${quizzesDir})`,
          file: displayPath,
        });
        continue;
      }
      if (!existsSync(quizCssPath)) {
        diagnostics.push({
          severity: "error",
          code: "E_QUIZ_CUSTOM_CSS_NOT_FOUND",
          message: `Per-quiz customCss file not found: ${quizCssPath}`,
          file: displayPath,
        });
        continue;
      }
      try {
        contents.push(readFileSync(quizCssPath, "utf8"));
      } catch (error) {
        diagnostics.push({
          severity: "error",
          code: "E_QUIZ_CUSTOM_CSS_READ",
          message: `Could not read per-quiz customCss: ${error instanceof Error ? error.message : String(error)}`,
          file: displayPath,
        });
      }
    }
    if (contents.length > 0) {
      quizCustomCss.set(entry.file, contents);
    }
  }

  const compiled = await compileQuizzes(loaded, cwd, quizzesDir, diagnostics);
  if (diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
    return { ok: false, outDir, quizzes: compiled.length, diagnostics };
  }

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, BUILD_MARKER), "Generated by web-quiz-framework; safe to delete.\n");

  const frameworkRoot = fileURLToPath(new URL("../../", import.meta.url));
  try {
    if (existsSync(join(frameworkRoot, "src", "client", "entries", "catalog.tsx"))) {
      // Development checkout: build the client from source.
      await buildClientBundles(frameworkRoot, outDir, basePath);
    } else if (existsSync(join(frameworkRoot, "client", ".vite", "manifest.json"))) {
      // Installed package: use the client assets shipped in the tarball.
      cpSync(join(frameworkRoot, "client"), join(outDir, "assets"), { recursive: true });
    } else {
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

  const manifestPath = join(outDir, "assets", ".vite", "manifest.json");
  if (!existsSync(manifestPath)) {
    diagnostics.push({
      severity: "error",
      code: "E_MANIFEST_NOT_FOUND",
      message: `Vite manifest not found at ${manifestPath}`,
    });
    return { ok: false, outDir, quizzes: compiled.length, diagnostics };
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest;

  const emitAsset = (content: string | Buffer, name: string, extension: string): string => {
    const hash = createHash("sha256").update(content).digest("hex").slice(0, 8);
    const fileName = `${name}-${hash}${extension}`;
    writeFileSync(join(outDir, "assets", fileName), content);
    return withBase(basePath, `assets/${fileName}`);
  };

  const customStylesheet =
    customCssContents.length === 0
      ? undefined
      : emitAsset(
          `@layer wqf-overrides {\n${customCssContents.map((content) => content.trimEnd()).join("\n")}\n}\n`,
          "wqf-custom",
          ".css",
        );

  const faviconHref =
    favicon === undefined
      ? DEFAULT_FAVICON
      : emitAsset(favicon.content, "favicon", favicon.extension);

  const logoHref = logo === undefined ? undefined : emitAsset(logo.content, "logo", logo.extension);

  // Only ship KaTeX's CSS and fonts when a quiz actually compiled math.
  if (compiled.some((entry) => containsKatex(entry.compiled))) {
    copyKatexAssets(outDir);
  }
  for (const entry of compiled) {
    copyMediaAssets(outDir, entry.assets);
  }

  const catalogData: CatalogData = {
    title: config.title,
    description: config.description,
    ...(logoHref === undefined ? {} : { logo: logoHref }),
    quizzes: compiled
      .map((entry) => toCatalogEntry(entry, config.includeSources))
      .sort((a, b) => a.title.localeCompare(b.title)),
  };
  mkdirSync(join(outDir, "data"), { recursive: true });
  writeFileSync(
    join(outDir, "data", "catalog.json"),
    `${JSON.stringify(catalogData, null, 2)}\n`,
    "utf8",
  );

  const katexStylesheet = withBase(basePath, "assets/katex/katex.min.css");
  const catalogAssets = pageAssets(
    manifest,
    basePath,
    "catalog",
    customStylesheet === undefined ? [] : [customStylesheet],
  );
  writeFileSync(
    join(outDir, "index.html"),
    renderCatalogPage({
      site: { ...config, basePath },
      data: catalogData,
      assets: catalogAssets,
      faviconHref,
      liveReload: options.liveReload,
    }),
    "utf8",
  );

  for (const entry of compiled) {
    const quizStylesheets: string[] = [];
    if (containsKatex(entry.compiled)) {
      quizStylesheets.push(katexStylesheet);
    }
    if (customStylesheet !== undefined) {
      quizStylesheets.push(customStylesheet);
    }
    const quizCustom = quizCustomCss.get(entry.file);
    if (quizCustom !== undefined) {
      quizStylesheets.push(
        emitAsset(
          `@layer wqf-overrides {\n${quizCustom.map((content) => content.trimEnd()).join("\n")}\n}\n`,
          "wqf-quiz-custom",
          ".css",
        ),
      );
    }

    const quizDir = join(outDir, "quizzes", entry.slug);
    mkdirSync(quizDir, { recursive: true });
    writeFileSync(
      join(quizDir, "index.html"),
      renderQuizPage({
        site: { ...config, basePath },
        quiz: entry.compiled,
        assets: pageAssets(manifest, basePath, "quiz", quizStylesheets),
        faviconHref,
        liveReload: options.liveReload,
      }),
      "utf8",
    );
  }

  return { ok: true, outDir, quizzes: compiled.length, diagnostics, quizzesDir };
}
