import { QuizDocumentSchema, type QuizDocument } from "../schema";
import type { Diagnostic } from "./diagnostics";
import { lintQuiz } from "./lint";
import { issueToDiagnostic } from "./schema-diagnostics";

export interface ParseJsonOptions {
  /** Display path recorded on diagnostics (defaults to none). */
  file?: string;
}

export type JsonQuizParseResult =
  | { ok: true; quiz: QuizDocument; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] };

/** Removes the redundant "in JSON at position N" suffix from V8 messages. */
function cleanJsonErrorMessage(message: string): string {
  return message
    .replace(/\s+in JSON at position \d+(?:\s+\(line \d+ column \d+\))?$/i, "")
    .replace(/\s+at position \d+(?:\s+\(line \d+ column \d+\))?$/i, "");
}

/** Converts a 0-based offset into a 1-based line/column pair. */
function offsetToLineColumn(source: string, offset: number): { line: number; column: number } {
  const prefix = source.slice(0, offset);
  const lastNewline = prefix.lastIndexOf("\n");
  return { line: prefix.split("\n").length, column: offset - lastNewline };
}

/** Finds `token` outside JSON string literals (fallback for V8 messages without a position). */
function findTokenOutsideStrings(source: string, token: string): number {
  if (token === "") {
    return -1;
  }
  let inString = false;
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (source.startsWith(token, index)) {
      return index;
    }
  }
  return -1;
}

/** Derives a 1-based line/column from a V8 JSON syntax error message. */
function locateJsonSyntaxError(
  source: string,
  message: string,
): { line?: number; column?: number } {
  const positionMatch = /position (\d+)/.exec(message);
  if (positionMatch?.[1] !== undefined) {
    return offsetToLineColumn(source, Number(positionMatch[1]));
  }
  const lineColumnMatch = /\(line (\d+) column (\d+)\)/.exec(message);
  if (lineColumnMatch?.[1] !== undefined && lineColumnMatch[2] !== undefined) {
    return { line: Number(lineColumnMatch[1]), column: Number(lineColumnMatch[2]) };
  }
  if (/Unexpected end of JSON input/i.test(message)) {
    return offsetToLineColumn(source, source.length);
  }
  const tokenMatch = /Unexpected token '(.+?)'/.exec(message);
  if (tokenMatch?.[1] !== undefined) {
    const offset = findTokenOutsideStrings(source, tokenMatch[1]);
    if (offset >= 0) {
      return offsetToLineColumn(source, offset);
    }
  }
  return {};
}

/**
 * Parses and validates a `.json` quiz source string into the canonical
 * `QuizDocument`. Syntax errors carry line/column; schema errors carry the
 * JSON path (see docs/SCHEMA.md §6).
 */
export function parseQuizJson(source: string, options: ParseJsonOptions = {}): JsonQuizParseResult {
  let data: unknown;
  try {
    data = JSON.parse(source) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      diagnostics: [
        {
          severity: "error",
          code: "E_JSON_SYNTAX",
          message: `Invalid JSON: ${cleanJsonErrorMessage(message)}`,
          file: options.file,
          ...locateJsonSyntaxError(source, message),
        },
      ],
    };
  }

  const result = QuizDocumentSchema.safeParse(data);
  if (!result.success) {
    return {
      ok: false,
      diagnostics: result.error.issues.map((issue) =>
        issueToDiagnostic(issue, { file: options.file }),
      ),
    };
  }

  return { ok: true, quiz: result.data, diagnostics: lintQuiz(result.data, options.file) };
}
