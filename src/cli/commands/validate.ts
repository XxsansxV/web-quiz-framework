import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { formatDiagnostic, hasErrors, type Diagnostic } from "../../parsers/diagnostics";
import { parseQuizJson } from "../../parsers/json";

export type ValidateFormat = "text" | "json";

export interface ValidateOptions {
  format?: ValidateFormat;
  cwd?: string;
  /** Output sink; defaults to `process.stdout.write`. */
  write?: (text: string) => void;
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
  if (extension === ".md") {
    // Markdown parsing lands in Phase 2; explicit paths fail loudly, while
    // directory scans only warn so mixed folders remain usable.
    diagnostics.push({
      severity: explicit ? "error" : "warning",
      code: explicit ? "E_UNSUPPORTED_FORMAT" : "W_UNSUPPORTED_FORMAT",
      message: "Markdown quizzes are not supported yet; .md parsing lands in Phase 2.",
      file,
    });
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

/** Validates every `.json` quiz reachable from the given paths. */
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
    diagnostics.push(...parseQuizJson(source, { file: displayPath }).diagnostics);
  }

  return { valid: !hasErrors(diagnostics), files: files.length, diagnostics };
}

/** Runs `wqf validate` and returns the process exit code (0 ok, 1 errors). */
export function runValidate(inputs: readonly string[], options: ValidateOptions = {}): number {
  const report = validatePaths(inputs, options);
  const write =
    options.write ??
    ((text: string): void => {
      process.stdout.write(text);
    });

  if ((options.format ?? "text") === "json") {
    write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    for (const diagnostic of report.diagnostics) {
      write(`${formatDiagnostic(diagnostic)}\n`);
    }
    const errors = report.diagnostics.filter(
      (diagnostic) => diagnostic.severity === "error",
    ).length;
    write(
      errors === 0
        ? `${report.files} quiz file(s) valid.\n`
        : `${report.files} file(s) checked, ${errors} error(s).\n`,
    );
  }

  return report.valid ? 0 : 1;
}
