export const DIAGNOSTIC_SEVERITIES = ["error", "warning", "info"] as const;

export type DiagnosticSeverity = (typeof DIAGNOSTIC_SEVERITIES)[number];

/**
 * Structured validation diagnostic shared by `validate`, `convert`, `build`,
 * and `dev` (see docs/SCHEMA.md §6). Location fields are best-effort: `path`
 * is always available for schema errors, while `line`/`column` are only
 * available when the source format exposes them.
 */
export interface Diagnostic {
  severity: DiagnosticSeverity;
  code: string;
  message: string;
  file?: string;
  line?: number;
  column?: number;
  path?: string;
}

/** Renders a dotted/bracketed schema path, e.g. `questions[2].options`. */
export function formatPath(segments: readonly PropertyKey[]): string {
  return segments.reduce<string>((result, segment, index) => {
    if (typeof segment === "number") {
      return `${result}[${segment}]`;
    }
    const key = String(segment);
    return index === 0 ? key : `${result}.${key}`;
  }, "");
}

/** Renders one diagnostic in the human-readable CLI format. */
export function formatDiagnostic(diagnostic: Diagnostic): string {
  const location =
    diagnostic.file === undefined
      ? undefined
      : [diagnostic.file, diagnostic.line, diagnostic.column]
          .filter((part) => part !== undefined)
          .join(":");
  const heading = [location, diagnostic.severity, `[${diagnostic.code}]`, diagnostic.path]
    .filter((part) => part !== undefined && part !== "")
    .join("  ");
  return `${heading}\n  ${diagnostic.message}`;
}

/** Renders a list of diagnostics, separated by blank lines. */
export function formatDiagnostics(diagnostics: readonly Diagnostic[]): string {
  return diagnostics.map(formatDiagnostic).join("\n");
}

/** Whether any diagnostic is an error (warnings/info do not fail a run). */
export function hasErrors(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((diagnostic) => diagnostic.severity === "error");
}
