import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Question, QuizDocument } from "../schema";
import { resolveQuizSlug } from "../schema";
import { escapeHtml } from "./templates";

export type ExportFormat = "csv" | "qti" | "scorm";

export interface ExportResult {
  output: string;
  files: string[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function csvField(value: string | number): string {
  const raw = String(value);
  // A leading =, +, -, or @ makes spreadsheets evaluate the cell as a formula.
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const HTML_TEXT_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
};

/**
 * Escapes text for an HTML-rendering consumer (Anki renders imported fields as HTML, so a literal
 * `<h1>` must arrive as `&lt;h1&gt;` to be shown as text). Markdown-escaped `\<`/`\>` lose the
 * backlash. Quotes are left alone: CSV quoting handles them, and text content needs no quote escaping.
 */
function escapeHtmlText(value: string): string {
  // One pass: an optional Markdown backlash, then &, < or >. The lookup uses the matched char.
  return value.replace(/\\?[<>&]/g, (matched) => HTML_TEXT_ESCAPES[matched.slice(-1)] ?? matched);
}

/** Human-readable correct answer for exports and handouts. */
export function answerSummary(question: Question): string {
  switch (question.type) {
    case "single-choice":
    case "terminal-output":
      return question.options.find((option) => option.id === question.correctOptionId)?.text ?? "";
    case "multi-select":
      return question.correctOptionIds
        .map((id) => question.options.find((option) => option.id === id)?.text ?? id)
        .join(" | ");
    case "true-false":
      return String(question.correctAnswer);
    case "short-answer":
      return [
        ...question.acceptedAnswers,
        ...(question.regexPattern === undefined ? [] : [`regex: ${question.regexPattern}`]),
      ].join(" | ");
    case "long-answer":
      return (
        question.sampleAnswer ?? question.keywords?.map((keyword) => keyword.term).join(" | ") ?? ""
      );
    case "ordering":
      return (question.correctOrder ?? question.items.map((item) => item.id))
        .map((id) => question.items.find((item) => item.id === id)?.text ?? id)
        .join(" > ");
    case "matching":
      return question.pairs.map((pair) => `${pair.left} => ${pair.right}`).join(" | ");
    case "cloze":
      return question.blanks
        .map((blank) => `${blank.id}: ${blank.acceptedAnswers.join(" / ")}`)
        .join(" | ");
  }
}

/** Flat question table for spreadsheet interop. */
export function quizToCsv(quiz: QuizDocument): string {
  const header = "id,type,points,prompt,answer";
  const rows = quiz.questions.map((question) =>
    [
      question.id,
      question.type,
      question.points,
      escapeHtmlText(question.prompt),
      escapeHtmlText(answerSummary(question)),
    ]
      .map(csvField)
      .join(","),
  );
  return [header, ...rows].join("\n") + "\n";
}

function handoutQuestion(question: Question, index: number): string {
  const options =
    "options" in question
      ? `<ol class="options">${question.options
          .map((option) => `<li>${escapeHtml(option.text)}</li>`)
          .join("")}</ol>`
      : "";
  return `<section class="question">
  <h2>Question ${index + 1}${question.title === undefined ? "" : `: ${escapeHtml(question.title)}`}</h2>
  <div class="prompt">${escapeHtml(question.prompt)}</div>
  ${options}
  <details><summary>Answer</summary><p>${escapeHtml(answerSummary(question))}</p></details>
</section>`;
}

/** Writes a SCORM 1.2 content package (static handout SCO, no LMS tracking). */
export function writeScormPackage(quiz: QuizDocument, outDir: string): ExportResult {
  const slug = resolveQuizSlug(quiz);
  mkdirSync(outDir, { recursive: true });

  const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(quiz.title)}</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <main class="handout">
      <h1>${escapeHtml(quiz.title)}</h1>
      ${quiz.description === "" ? "" : `<p class="description">${escapeHtml(quiz.description)}</p>`}
      ${quiz.intro === undefined ? "" : `<section class="intro">${escapeHtml(quiz.intro)}</section>`}
      ${quiz.questions.map((question, index) => handoutQuestion(question, index)).join("\n")}
    </main>
  </body>
</html>
`;
  const styles = `body { font-family: system-ui, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
.handout { max-width: 48rem; margin: 0 auto; padding: 1.5rem; }
.question { background: #fff; border: 1px solid #cbd5e1; padding: 1rem 1.25rem; margin: 1rem 0; }
.prompt { white-space: pre-wrap; }
.options { margin: 0.5rem 0; }
details { margin-top: 0.5rem; }
summary { cursor: pointer; font-weight: 600; }
`;
  writeFileSync(join(outDir, "index.html"), indexHtml, "utf8");
  writeFileSync(join(outDir, "styles.css"), styles, "utf8");

  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${escapeXml(slug)}-scorm" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG-1">
    <organization identifier="ORG-1">
      <title>${escapeXml(quiz.title)}</title>
      <item identifier="ITEM-1" identifierref="RES-1">
        <title>${escapeXml(quiz.title)}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES-1" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html" />
      <file href="styles.css" />
    </resource>
  </resources>
</manifest>
`;
  writeFileSync(join(outDir, "imsmanifest.xml"), manifest, "utf8");

  return { output: outDir, files: ["imsmanifest.xml", "index.html", "styles.css"] };
}
