import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { hasErrors, type Diagnostic } from "../../parsers/diagnostics";
import { parseQuizJson } from "../../parsers/json";
import { parseQuizMarkdown } from "../../parsers/markdown";
import { checkSite } from "../../generator";
import { plainStyler, type Styler } from "../style";
import { formatDiagnosticStyled } from "../format";

export type ValidateFormat = "text" | "json";

export interface ValidateOptions {
  format?: ValidateFormat;
  cwd?: string;
  /** Output sink; defaults to `process.stdout.write`. */
  write?: (text: string) => void;
  /** styler */
  style?: Styler;
}

export interface ValidateReport {
  valid: boolean;
  files: number;
  diagnostics: Diagnostic[];
}

const SUPPORTED_EXTENSIONS = new Set([".json", ".md"]);
const IGNORED_DIRECTORIES = new Set(["node_modules", "dist", "coverage"]);

function addFile(
  file: string,
  files: Set<string>,
  diagnostics: Diagnostic[],
  explicit: boolean,
): void {
  const extension = extname(file).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(extension)) {
    if (explicit) {
      diagnostics.push({
        severity: "error",
        code: "E_UNSUPPORTED_FILE",
        message: `Unsupported file type "${extension || "(none)"}"; expected .json or .md`,
        file,
      });
    }
    return;
  }
  files.add(file);
}

function walkDirectory(dir: string, files: Set<string>, diagnostics: Diagnostic[]): void {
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
    if (entry.name.startsWith(".")) {
      continue;
    }
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRECTORIES.has(entry.name)) {
        walkDirectory(fullPath, files, diagnostics);
      }
    } else if (entry.isFile()) {
      addFile(fullPath, files, diagnostics, false);
    }
  }
}

/** Resolves input files/directories into a sorted, de-duplicated quiz file list. */
export function collectQuizFiles(
  inputs: readonly string[],
  cwd: string,
  diagnostics: Diagnostic[],
): string[] {
  const files = new Set<string>();
  for (const input of inputs) {
    const absolute = resolve(cwd, input);
    let stats;
    try {
      stats = statSync(absolute);
    } catch {
      diagnostics.push({
        severity: "error",
        code: "E_PATH_NOT_FOUND",
        message: `Path not found: ${input}`,
      });
      continue;
    }
    if (stats.isDirectory()) {
      walkDirectory(absolute, files, diagnostics);
    } else if (stats.isFile()) {
      addFile(absolute, files, diagnostics, true);
    }
  }
  return [...files].sort();
}

/** Validates every `.json` / `.md` quiz reachable from the given paths. */
export function validatePaths(
  inputs: readonly string[],
  options: Pick<ValidateOptions, "cwd"> = {},
): ValidateReport {
  const cwd = options.cwd ?? process.cwd();
  const diagnostics: Diagnostic[] = [];
  const files = collectQuizFiles(inputs, cwd, diagnostics);

  if (inputs.length === 0) {
    diagnostics.push({
      severity: "error",
      code: "E_NO_INPUT",
      message: "No quiz paths provided",
    });
  }

  for (const file of files) {
    const relativePath = relative(cwd, file);
    const displayPath = relativePath.startsWith("..") ? file : relativePath || file;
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
  }

  return { valid: !hasErrors(diagnostics), files: files.length, diagnostics };
}

export interface ValidateSiteOptions extends ValidateOptions {
  configPath?: string;
  allowExternalResources?: boolean;
}

/**
 * `wqf validate` without paths: checks the whole site the way `wqf build`
 * does (config, quizzes, media, stylesheets, external resources) without
 * writing anything.
 */
export async function validateSite(options: ValidateSiteOptions = {}): Promise<ValidateReport> {
  const check = await checkSite({
    cwd: options.cwd,
    configPath: options.configPath,
    allowExternalResources: options.allowExternalResources,
  });
  return { valid: check.ok, files: check.quizzes, diagnostics: check.diagnostics };
}

/** Runs `wqf validate` on the whole site and returns the exit code (0 ok, 1 errors). */
export async function runValidateSite(options: ValidateSiteOptions = {}): Promise<number> {
  return printReport(await validateSite(options), options, "site");
}

/** Runs `wqf validate` and returns the process exit code (0 ok, 1 errors). */
export function runValidate(inputs: readonly string[], options: ValidateOptions = {}): number {
  return printReport(validatePaths(inputs, options), options, "files");
}

function printReport(
  report: ValidateReport,
  options: ValidateOptions,
  scope: "files" | "site",
): number {
  const write =
    options.write ??
    ((text: string): void => {
      process.stdout.write(text);
    });

  if ((options.format ?? "text") === "json") {
    write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    const style = options.style ?? plainStyler;
    for (const diagnostic of report.diagnostics) {
      write(`${formatDiagnosticStyled(diagnostic, style)}\n`);
    }
    const errors = report.diagnostics.filter(
      (diagnostic) => diagnostic.severity === "error",
    ).length;
    write(
      errors === 0
        ? `\n${style.success(`${report.files} quiz file(s) valid.`)}\n`
        : `\n${report.files} file(s) checked, ${style.error(`${errors} error(s).`)}\n`,
    );
    if (errors === 0 && scope === "files") {
      write(
        "Checked the quiz files only. Run `wqf validate` without paths to also check media, stylesheets, and files from other sites.\n",
      );
    }
  }

  return report.valid ? 0 : 1;
}
