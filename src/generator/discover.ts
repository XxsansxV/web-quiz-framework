import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { isInsideDirectory } from "../content";
import type { Diagnostic } from "../parsers/diagnostics";
import { parseQuizJson } from "../parsers/json";
import { parseQuizMarkdown } from "../parsers/markdown";
import { resolveQuizSlug, type QuizDocument } from "../schema";
import type { CssSource } from "./external";
import type { SiteFile } from "./site-config";
import { toPathList } from "./paths";

export interface LoadedQuiz {
  file: string;
  quiz: QuizDocument;
  slug: string;
  source: string;
  format: "json" | "md";
}

/** Recursively finds `.json`/`.md` quizzes, ignoring `_`-prefixed files and `assets/`. */
export function discoverQuizFiles(directory: string, diagnostics: Diagnostic[]): string[] {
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

/** Reads and parses each quiz file, collecting diagnostics for the ones that fail. */
export function loadQuizzes(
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
    diagnostics.push(...result.diagnostics);
    if (!result.ok) {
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

/** Drops quizzes whose slug was already used, with an error diagnostic. */
export function uniqueBySlug(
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

/**
 * Reads each quiz's own `customCss` (relative to the quiz file, `.css` only,
 * and inside the quizzes directory), keyed by quiz file.
 */
export function readQuizCustomCss(
  loaded: readonly LoadedQuiz[],
  cwd: string,
  quizzesDir: string,
  diagnostics: Diagnostic[],
): Map<string, CssSource[]> {
  const quizCustomCss = new Map<string, CssSource[]>();
  for (const entry of loaded) {
    const cssFiles = toPathList(entry.quiz.customCss);
    if (cssFiles.length === 0) {
      continue;
    }
    const displayPath = relative(cwd, entry.file) || entry.file;
    const contents: CssSource[] = [];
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
      // The lexical check above can't see symlinks: follow them and check again.
      if (!isInsideDirectory(realpathSync(quizzesDir), realpathSync(quizCssPath))) {
        diagnostics.push({
          severity: "error",
          code: "E_QUIZ_CUSTOM_CSS_OUTSIDE_ROOT",
          message: `Per-quiz customCss "${cssFile}" links to a file outside the quizzes directory (${quizzesDir})`,
          file: displayPath,
        });
        continue;
      }
      try {
        contents.push({ path: quizCssPath, content: readFileSync(quizCssPath, "utf8") });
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

  return quizCustomCss;
}

/**
 * Read each quiz's `socialImage` relative to quiz file (PNG, JPG, WebP only and inside quizzesDir), keyed by quiz file.
 */
export function readQuizSocialImages(
  loaded: readonly LoadedQuiz[],
  cwd: string,
  quizzesDir: string,
  diagnostics: Diagnostic[],
): Map<string, SiteFile> {
  const quizSocialImages = new Map<string, SiteFile>();
  for (const entry of loaded) {
    const socialImage = entry.quiz.socialImage;
    if (socialImage === undefined) {
      continue;
    }
    const displayPath = relative(cwd, entry.file) || entry.file;
    const imagePath = resolve(dirname(entry.file), socialImage);

    if (!/^\.(?:png|jpe?g|webp)$/i.test(extname(imagePath))) {
      diagnostics.push({
        severity: "error",
        code: "E_QUIZ_SOCIAL_IMAGE_TYPE",
        message: `${socialImage} must be a PNG, JPG or WebP image file.`,
        file: displayPath,
        path: "socialImage",
      });
      continue;
    }

    if (!isInsideDirectory(quizzesDir, imagePath)) {
      diagnostics.push({
        severity: "error",
        code: "E_QUIZ_SOCIAL_IMAGE_OUTSIDE_ROOT",
        message: `Per-quiz custom social image "${socialImage}" points outside quiz root (${quizzesDir})`,
        file: displayPath,
        path: "socialImage",
      });
      continue;
    }

    if (!existsSync(imagePath)) {
      diagnostics.push({
        severity: "error",
        code: "E_QUIZ_SOCIAL_IMAGE_NOT_FOUND",
        message: `Per-quiz custom social image not found: "${socialImage}"`,
        file: displayPath,
        path: "socialImage",
      });
      continue;
    }

    if (!isInsideDirectory(realpathSync(quizzesDir), realpathSync(imagePath))) {
      diagnostics.push({
        severity: "error",
        code: "E_QUIZ_SOCIAL_IMAGE_OUTSIDE_ROOT",
        message: `Per-quiz custom social image "${socialImage}" links outside quiz root (${quizzesDir})`,
        file: displayPath,
        path: "socialImage",
      });
      continue;
    }

    try {
      quizSocialImages.set(entry.file, {
        content: readFileSync(imagePath),
        extension: extname(imagePath),
      });
    } catch (error) {
      diagnostics.push({
        severity: "error",
        code: "E_QUIZ_SOCIAL_IMAGE_READ",
        message: `Could not read per-quiz custom social image: ${error instanceof Error ? error.message : String(error)}`,
        file: displayPath,
        path: "socialImage",
      });
    }
  }
  return quizSocialImages;
}
