import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";
import { QuizDocumentSchema } from "./quiz";

/** Committed JSON Schema location, relative to the repository root. */
export const QUIZ_JSON_SCHEMA_PATH = fileURLToPath(
  new URL("../../schemas/quiz.schema.json", import.meta.url),
);

/**
 * Renders `schemas/quiz.schema.json` from the canonical Zod schema so JSON
 * authors get IDE autocomplete. Cross-field refinements are runtime-only and
 * therefore not represented in the generated JSON Schema.
 */
export function generateQuizJsonSchema(): string {
  const jsonSchema = z.toJSONSchema(QuizDocumentSchema, {
    target: "draft-2020-12",
    io: "input",
    unrepresentable: "any",
  });
  return `${JSON.stringify(jsonSchema, null, 2)}\n`;
}

/** Writes the generated JSON Schema to disk and returns the written path. */
export function writeQuizJsonSchema(path = QUIZ_JSON_SCHEMA_PATH): string {
  const content = generateQuizJsonSchema();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
  return path;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(resolve(entry)).href) {
  const path = writeQuizJsonSchema();
  process.stdout.write(`Wrote ${path}\n`);
}
