import { readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { quizToCsv, writeScormPackage, type ExportFormat } from "../../generator/export";
import { writeQtiPackage } from "../../generator/qti";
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
export async function runExport(input: string, options: ExportCommandOptions): Promise<number> {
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
  if (options.format === "qti") {
    const qti = await writeQtiPackage(quiz, outDir, { sourceDir: dirname(resolve(input)) });
    for (const issue of qti.issues) {
      writeError(`wqf export: ${issue.severity ?? "error"} [${issue.code}] ${issue.message}\n`);
    }
    if (qti.files.length === 0) {
      return 1;
    }
    write(`Wrote ${qti.files.length} file(s) to ${qti.output}\n`);
    return 0;
  }
  const result = writeScormPackage(quiz, outDir);
  write(`Wrote ${result.files.length} file(s) to ${result.output}\n`);
  return 0;
}
