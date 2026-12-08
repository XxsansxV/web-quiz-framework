import { readFileSync, writeFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { importQuiz, type ImportFormat } from "../../parsers/import";
import { serializeQuizToJson, serializeQuizToMarkdown } from "../../parsers/serializer";

export interface ImportCommandOptions {
  to?: "json" | "md";
  output?: string;
  title?: string;
  id?: string;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
}

/** Runs `wqf import` and returns the process exit code. */
export function runImport(input: string, options: ImportCommandOptions = {}): number {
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

  const extension = extname(input).toLowerCase();
  const format: ImportFormat | undefined =
    extension === ".csv"
      ? "csv"
      : extension === ".txt" || extension === ".tsv"
        ? "anki"
        : undefined;
  if (format === undefined) {
    writeError(
      `wqf import: unsupported file type "${extension || "(none)"}"; expected .csv, .txt, or .tsv\n`,
    );
    return 1;
  }

  let source: string;
  try {
    source = readFileSync(input, "utf8");
  } catch (error) {
    writeError(
      `wqf import: could not read ${input}: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    return 1;
  }

  try {
    const quiz = importQuiz(source, format, {
      sourceName: basename(input),
      title: options.title,
      id: options.id,
    });
    const output = options.to === "md" ? serializeQuizToMarkdown(quiz) : serializeQuizToJson(quiz);
    if (options.output !== undefined) {
      writeFileSync(options.output, output, "utf8");
    } else {
      write(output);
    }
    return 0;
  } catch (error) {
    writeError(`wqf import: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}
