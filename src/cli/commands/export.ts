import { readFileSync, writeFileSync } from "node:fs";
import { extname } from "node:path";
import {
  quizToCsv,
  writeQtiPackage,
  writeScormPackage,
  type ExportFormat,
} from "../../generator/export";
import { parseQuizJson } from "../../parsers/json";
import { parseQuizMarkdown } from "../../parsers/markdown";
import { resolveQuizSlug, type QuizDocument } from "../../schema";

export interface ExportCommandOptions {
  format: ExportFormat;
  output?: string;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
}

function readQuiz(input: string): QuizDocument | undefined {
  const source = readFileSync(input, "utf8");
  const result =
    extname(input).toLowerCase() === ".md"
      ? parseQuizMarkdown(source, { file: input })
      : parseQuizJson(source, { file: input });
  if (!result.ok) {
    return undefined;
  }
  return result.quiz;
}

/** Runs `wqf export` and returns the process exit code. */
export function runExport(input: string, options: ExportCommandOptions): number {
  const write =
    options.write ??
    ((text: string): void => {
      process.stdout.write(text);
    });
  const writeError =
    options.writeError ??
    ((text: string): void => {
      process.stderr.write(text);
    });

  let quiz: QuizDocument | undefined;
  try {
    quiz = readQuiz(input);
  } catch (error) {
    writeError(
      `wqf export: could not read ${input}: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    return 1;
  }
  if (quiz === undefined) {
    writeError(`wqf export: ${input} is not a valid quiz\n`);
    return 1;
  }

  if (options.format === "csv") {
    const csv = quizToCsv(quiz);
    if (options.output !== undefined) {
      writeFileSync(options.output, csv, "utf8");
    } else {
      write(csv);
    }
    return 0;
  }

  const outDir = options.output ?? `${resolveQuizSlug(quiz)}-${options.format}`;
  const result =
    options.format === "qti" ? writeQtiPackage(quiz, outDir) : writeScormPackage(quiz, outDir);
  write(`Wrote ${result.files.length} file(s) to ${result.output}\n`);
  return 0;
}
