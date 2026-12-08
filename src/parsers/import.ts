import { QuizDocumentSchema, type QuizDocument } from "../schema";

export type ImportFormat = "csv" | "anki";

export interface ImportOptions {
  title?: string;
  id?: string;
  /** Used for default title/id derivation (typically the file name). */
  sourceName?: string;
}

const HEADER_NAMES = new Set([
  "prompt",
  "question",
  "front",
  "term",
  "answer",
  "back",
  "definition",
]);

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug === "" ? "imported-quiz" : slug;
}

function humanize(value: string): string {
  const base = value.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ");
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** Minimal RFC-4180-style CSV reader (quotes, escaped quotes, newlines). */
export function parseCsvRows(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((cell) => cell.trim() !== ""));
}

/** Anki text export: tab-separated fields, `#` metadata lines skipped. */
export function parseAnkiRows(source: string): string[][] {
  return source
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "" && !line.startsWith("#"))
    .map((line) => line.split("\t"));
}

/** Converts Anki HTML fields to readable Markdown-ish plain text. */
function ankiFieldToText(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function isHeaderRow(row: readonly string[]): boolean {
  return (
    row.length >= 2 &&
    HEADER_NAMES.has((row[0] ?? "").trim().toLowerCase()) &&
    HEADER_NAMES.has((row[1] ?? "").trim().toLowerCase())
  );
}

function acceptedAnswersFor(answer: string): string[] {
  const parts = answer
    .split(/[|;]/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
  return parts.length > 1 ? [...new Set(parts)] : [answer.trim()];
}

/**
 * Imports Q/A rows from CSV (`prompt,answer`) or an Anki text export into a
 * canonical quiz of `short-answer` questions.
 */
export function importQuiz(
  source: string,
  format: ImportFormat,
  options: ImportOptions = {},
): QuizDocument {
  const rawRows = format === "csv" ? parseCsvRows(source) : parseAnkiRows(source);
  const rows = rawRows.filter((row) => !isHeaderRow(row));
  if (rows.length === 0) {
    throw new Error("No question rows found in the import file");
  }

  const sourceName = options.sourceName ?? "imported-quiz";
  const questions = rows
    .map((row, index) => {
      const rawPrompt = row[0] ?? "";
      const rawAnswer = row[1] ?? "";
      const prompt = format === "anki" ? ankiFieldToText(rawPrompt) : rawPrompt.trim();
      const answer = format === "anki" ? ankiFieldToText(rawAnswer) : rawAnswer.trim();
      if (prompt === "" || answer === "") {
        return undefined;
      }
      return {
        id: `q${index + 1}`,
        type: "short-answer" as const,
        prompt,
        acceptedAnswers: acceptedAnswersFor(answer),
        caseSensitive: false,
        trimWhitespace: true,
        normalizeWhitespace: true,
      };
    })
    .filter((question): question is NonNullable<typeof question> => question !== undefined);

  if (questions.length === 0) {
    throw new Error("No usable question rows found (each row needs a prompt and an answer)");
  }

  return QuizDocumentSchema.parse({
    schemaVersion: "1.0",
    id: options.id ?? slugify(sourceName),
    title: options.title ?? humanize(sourceName),
    description: `Imported from ${sourceName}.`,
    questions,
  });
}
