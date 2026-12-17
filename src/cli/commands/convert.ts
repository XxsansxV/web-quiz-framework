import { readFileSync, writeFileSync } from "node:fs";
import { extname } from "node:path";
import type { Diagnostic } from "../../parsers/diagnostics";
import { formatCliError, formatDiagnosticStyled } from "../format";
import { parseQuizJson } from "../../parsers/json";
import { parseQuizMarkdown } from "../../parsers/markdown";
import { serializeQuiz, type QuizOutputFormat } from "../../parsers/serializer";
import { plainStyler, type Styler } from "../style";

export interface ConvertOptions {
  to: QuizOutputFormat;
  output?: string;
  /** Content sink; defaults to `process.stdout.write`. */
  write?: (text: string) => void;
  /** Diagnostic sink; defaults to `process.stderr.write`. */
  writeError?: (text: string) => void;
  style?: Styler;
}

export type ConvertResult = { ok: true; output: string } | { ok: false; diagnostics: Diagnostic[] };

/**
 * Parses quiz source of the given format and re-serializes it to `to`.
 * Validation happens before serialization, so invalid input never converts.
 */
export function convertQuizSource(
  source: string,
  inputExtension: string,
  to: QuizOutputFormat,
  file?: string,
): ConvertResult {
  const extension = inputExtension.toLowerCase();
  let result;
  if (extension === ".json") {
    result = parseQuizJson(source, { file });
  } else if (extension === ".md") {
    result = parseQuizMarkdown(source, { file });
  } else {
    return {
      ok: false,
      diagnostics: [
        {
          severity: "error",
          code: "E_UNSUPPORTED_FILE",
          message: `Unsupported input type "${extension || "(none)"}"; expected .json or .md`,
          file,
        },
      ],
    };
  }
  if (!result.ok) {
    return { ok: false, diagnostics: result.diagnostics };
  }
  return { ok: true, output: serializeQuiz(result.quiz, to) };
}

/** Runs `wqf convert` and returns the process exit code (0 ok, 1 errors). */
export function runConvert(input: string, options: ConvertOptions): number {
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

  let source: string;
  try {
    source = readFileSync(input, "utf8");
  } catch (error) {
    writeError(
      formatCliError(
        "convert",
        `could not read ${input}: ${error instanceof Error ? error.message : String(error)}`,
        style,
      ),
    );
    return 1;
  }

  const result = convertQuizSource(source, extname(input), options.to, input);
  if (!result.ok) {
    for (const diagnostic of result.diagnostics) {
      writeError(`${formatDiagnosticStyled(diagnostic, style)}\n`);
    }
    return 1;
  }

  if (options.output !== undefined) {
    try {
      writeFileSync(options.output, result.output, "utf8");
    } catch (error) {
      writeError(
        formatCliError(
          "convert",
          `could not write ${options.output}: ${error instanceof Error ? error.message : String(error)}`,
          style,
        ),
      );
      return 1;
    }
  } else {
    write(result.output);
  }
  return 0;
}
