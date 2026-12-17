import { readFileSync, writeFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { importQuiz, type ImportFormat } from "../../parsers/import";
import { serializeQuizToJson, serializeQuizToMarkdown } from "../../parsers/serializer";
import { formatCliError } from "../format";
import { plainStyler, type Styler } from "../style";

export interface ImportCommandOptions {
  to?: "json" | "md";
  output?: string;
  title?: string;
  id?: string;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
  /** Styles errors on stderr; defaults to plain text. */
  style?: Styler;
}

/** Runs `wqf import` and returns the process exit code. */
export function runImport(input: string, options: ImportCommandOptions = {}): number {
  const style = options.style ?? plainStyler;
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
      formatCliError(
        "import",
        `unsupported file type "${extension || "(none)"}"; expected .csv, .txt, or .tsv`,
        style,
      ),
    );
    return 1;
  }

  let source: string;
  try {
    source = readFileSync(input, "utf8");
  } catch (error) {
    writeError(
      formatCliError(
        "import",
        `could not read ${input}: ${error instanceof Error ? error.message : String(error)}`,
        style,
      ),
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
    writeError(
      formatCliError("import", error instanceof Error ? error.message : String(error), style),
    );
    return 1;
  }
}
