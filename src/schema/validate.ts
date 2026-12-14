import { SiteConfigSchema } from "./config";
import { QuizDocumentSchema, type QuizDocument } from "./quiz";

/** One reason a quiz document is invalid. */
export interface QuizIssue {
  /** Stable code, as `wqf validate` reports it (`E_TOO_SMALL`, `E_UNKNOWN_OPTION_ID`, …). */
  code: string;
  message: string;
  /** Where in the document, e.g. `questions[2].options` (empty for the document itself). */
  path: string;
}

export type QuizValidationResult =
  { ok: true; quiz: QuizDocument } | { ok: false; issues: QuizIssue[] };

/** Minimal structural view of a schema issue (what Zod reports). */
export interface SchemaIssueLike {
  code: string;
  message: string;
  path: readonly PropertyKey[];
  params?: Record<string, unknown> | undefined;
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

/** Maps a schema issue (or a custom refinement's code) to a stable diagnostic code. */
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

/**
 * Validates a canonical JSON quiz (already parsed, e.g. with `JSON.parse`)
 * against `schemaVersion: "1.0"`. Returns the quiz with defaults applied, or
 * every issue with the same codes `wqf validate` prints. Markdown quizzes go
 * through `wqf validate` or `wqf convert`.
 */
export function validateQuiz(input: unknown): QuizValidationResult {
  const result = QuizDocumentSchema.safeParse(input);
  if (result.success) {
    return { ok: true, quiz: result.data };
  }
  return {
    ok: false,
    issues: result.error.issues.map((issue) => ({
      code: diagnosticCode(issue),
      message: issue.message,
      path: formatPath(issue.path),
    })),
  };
}

/** The top-level `quiz.config.json` fields this version knows. */
export const SITE_CONFIG_FIELDS: readonly string[] = Object.keys(SiteConfigSchema.shape);
