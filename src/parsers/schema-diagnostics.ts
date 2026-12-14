import { diagnosticCode, type SchemaIssueLike } from "../schema/validate";
import { formatPath, type Diagnostic } from "./diagnostics";

export { diagnosticCode };
export type { SchemaIssueLike };

export interface IssueDiagnosticOptions {
  file?: string | undefined;
  /** Best-effort source position for the issue. */
  position?: { line?: number; column?: number } | undefined;
  /** Overrides the path rendered from `issue.path`. */
  pathOverride?: string | undefined;
}

/** Converts a Zod issue into the framework's structured `Diagnostic`. */
export function issueToDiagnostic(
  issue: SchemaIssueLike,
  options: IssueDiagnosticOptions = {},
): Diagnostic {
  const path = options.pathOverride ?? formatPath(issue.path);
  return {
    severity: "error",
    code: diagnosticCode(issue),
    message: issue.message,
    file: options.file,
    ...options.position,
    path: path === "" ? undefined : path,
  };
}
