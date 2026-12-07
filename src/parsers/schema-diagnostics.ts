import { formatPath, type Diagnostic } from "./diagnostics";

/** Minimal structural view of a Zod issue, shared by all parsers. */
export interface SchemaIssueLike {
  code: string;
  message: string;
  path: readonly PropertyKey[];
  params?: Record<string, unknown> | undefined;
}

/** Maps a Zod issue code (or custom refinement code) to a stable diagnostic code. */
export function diagnosticCode(issue: SchemaIssueLike): string {
  const custom = issue.params?.["diagnosticCode"];
  if (typeof custom === "string") {
    return custom;
  }
  switch (issue.code) {
    case "invalid_type":
      return "E_INVALID_TYPE";
    case "too_small":
      return "E_TOO_SMALL";
    case "too_big":
      return "E_TOO_BIG";
    case "invalid_format":
      return "E_INVALID_FORMAT";
    case "invalid_value":
      return "E_INVALID_VALUE";
    case "invalid_union":
      return "E_INVALID_UNION";
    case "unrecognized_keys":
      return "E_UNRECOGNIZED_KEY";
    case "not_multiple_of":
      return "E_NOT_MULTIPLE_OF";
    default:
      return "E_INVALID_SCHEMA";
  }
}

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
