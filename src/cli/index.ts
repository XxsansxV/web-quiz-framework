#!/usr/bin/env node
import { parseArgs } from "node:util";
import { runBuild } from "./commands/build";
import { runConvert } from "./commands/convert";
import { runDev } from "./commands/dev";
import { runExport } from "./commands/export";
import { runImport } from "./commands/import";
import { runInit } from "./commands/init";
import { runValidate, runValidateSite } from "./commands/validate";
import { formatCliError } from "./format";
import { stylerFor, type Styler } from "./style";
import { VERSION } from "./version";

const USAGE = `wqf - web-quiz-framework CLI

Usage:
  wqf <command> [options]

Commands:
  validate [paths...]   Validate quiz files, or the whole site without paths (--format text|json)
  convert <input>       Convert between quiz formats (--to json|md)
  import <file>         Import CSV/Anki Q&A into a quiz (--to json|md)
  export <file>         Export a quiz (--format csv|qti|scorm)
  build                 Build the static quiz site
  dev                   Start the local development server
  init [dir]            Scaffold a starter quiz workspace

Options:
  -h, --help            Show this help
  -v, --version         Show the CLI version

Output is colored on a terminal. Every command except init accepts --no-color,
and NO_COLOR / FORCE_COLOR are honored.
`;

const VALIDATE_USAGE =
  "Usage: wqf validate [paths...] [--format text|json] [-c quiz.config.json] [--allow-external-resources] [--no-color]\n" +
  "With paths, checks those quiz files. Without paths, checks the whole site like wqf build, without writing it.";
const CONVERT_USAGE = "Usage: wqf convert <input> --to json|md [-o <output>] [--no-color]";
const BUILD_USAGE =
  "Usage: wqf build [-c quiz.config.json] [-o dist] [--base /] [--allow-external-resources] [--no-color]";
const DEV_USAGE =
  "Usage: wqf dev [-c quiz.config.json] [--port 4173] [--allow-external-resources] [--no-color]";
const INIT_USAGE = "Usage: wqf init [dir]";
const IMPORT_USAGE =
  "Usage: wqf import <file.csv|file.txt> [--to json|md] [-o <output>] [--no-color]";
const EXPORT_USAGE =
  "Usage: wqf export <quiz.json|quiz.md> --format csv|qti|scorm [-o <path>] [--no-color]";

/**
 * Styler for error messages on stderr. Errors can happen while parsing the
 * arguments, before `--no-color` has been read, so look at the raw list.
 */
function errorStyle(args: readonly string[]): Styler {
  return stylerFor(process.stderr, args.includes("--no-color"));
}

async function runValidateCommand(args: readonly string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      allowPositionals: true,
      options: {
        format: { type: "string", short: "f", default: "text" },
        config: { type: "string", short: "c" },
        "allow-external-resources": { type: "boolean", default: false },
        "no-color": { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    process.stderr.write(
      formatCliError(
        "validate",
        `${error instanceof Error ? error.message : String(error)}`,
        errorStyle(args),
      ),
    );
    return 1;
  }

  const { values, positionals } = parsed;
  if (values.help) {
    process.stdout.write(`${VALIDATE_USAGE}\n`);
    return 0;
  }
  if (values.format !== "text" && values.format !== "json") {
    process.stderr.write(
      formatCliError("validate", `--format must be "text" or "json"`, errorStyle(args)),
    );
    return 1;
  }
  const style = stylerFor(process.stdout, values["no-color"]);
  if (positionals.length === 0) {
    return runValidateSite({
      format: values.format,
      configPath: values.config,
      allowExternalResources: values["allow-external-resources"],
      style,
    });
  }
  if (values.config !== undefined || values["allow-external-resources"]) {
    process.stderr.write(
      formatCliError(
        "validate",
        `-c and --allow-external-resources apply only when checking the whole site (no paths)`,
        errorStyle(args),
      ),
    );
    return 1;
  }

  return runValidate(positionals, { format: values.format, style: style });
}

function runConvertCommand(args: readonly string[]): number {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      allowPositionals: true,
      options: {
        to: { type: "string", short: "t" },
        output: { type: "string", short: "o" },
        help: { type: "boolean", short: "h", default: false },
        "no-color": { type: "boolean", default: false },
      },
    });
  } catch (error) {
    process.stderr.write(
      formatCliError(
        "convert",
        `${error instanceof Error ? error.message : String(error)}`,
        errorStyle(args),
      ),
    );
    return 1;
  }

  const { values, positionals } = parsed;
  if (values.help) {
    process.stdout.write(`${CONVERT_USAGE}\n`);
    return 0;
  }
  if (values.to !== "json" && values.to !== "md") {
    process.stderr.write(
      formatCliError("convert", `--to is required and must be "json" or "md"`, errorStyle(args)),
    );
    return 1;
  }
  const style = stylerFor(process.stderr, values["no-color"]);
  const [input] = positionals;
  if (input === undefined || positionals.length > 1) {
    process.stderr.write(`${CONVERT_USAGE}\n`);
    return 1;
  }

  return runConvert(input, { to: values.to, output: values.output, style });
}

async function runBuildCommand(args: readonly string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      allowPositionals: false,
      options: {
        config: { type: "string", short: "c" },
        out: { type: "string", short: "o" },
        base: { type: "string" },
        "allow-external-resources": { type: "boolean", default: false },
        "no-color": { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    process.stderr.write(
      formatCliError(
        "build",
        `${error instanceof Error ? error.message : String(error)}`,
        errorStyle(args),
      ),
    );
    return 1;
  }

  const { values } = parsed;
  if (values.help) {
    process.stdout.write(`${BUILD_USAGE}\n`);
    return 0;
  }
  const style = stylerFor(process.stderr, values["no-color"]);

  return runBuild({
    configPath: values.config,
    outDir: values.out,
    basePath: values.base,
    allowExternalResources: values["allow-external-resources"],
    style,
  });
}

async function runDevCommand(args: readonly string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      allowPositionals: false,
      options: {
        config: { type: "string", short: "c" },
        out: { type: "string", short: "o" },
        base: { type: "string" },
        port: { type: "string" },
        "allow-external-resources": { type: "boolean", default: false },
        "no-color": { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    process.stderr.write(
      formatCliError(
        "dev",
        `${error instanceof Error ? error.message : String(error)}`,
        errorStyle(args),
      ),
    );
    return 1;
  }

  const { values } = parsed;
  if (values.help) {
    process.stdout.write(`${DEV_USAGE}\n`);
    return 0;
  }
  let port: number | undefined;
  if (values.port !== undefined) {
    port = Number(values.port);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      process.stderr.write(
        formatCliError("dev", `--port must be an integer between 0 and 65535`, errorStyle(args)),
      );
      return 1;
    }
  }
  return runDev({
    configPath: values.config,
    outDir: values.out,
    basePath: values.base,
    port,
    allowExternalResources: values["allow-external-resources"],
    style: stylerFor(process.stderr, values["no-color"]),
  });
}

function runInitCommand(args: readonly string[]): number {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      allowPositionals: true,
      options: {
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    process.stderr.write(
      formatCliError(
        "init",
        `${error instanceof Error ? error.message : String(error)}`,
        errorStyle(args),
      ),
    );
    return 1;
  }

  const { values, positionals } = parsed;
  if (values.help) {
    process.stdout.write(`${INIT_USAGE}\n`);
    return 0;
  }
  if (positionals.length > 1) {
    process.stderr.write(`${INIT_USAGE}\n`);
    return 1;
  }
  return runInit(positionals[0]);
}

function runImportCommand(args: readonly string[]): number {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      allowPositionals: true,
      options: {
        to: { type: "string", short: "t" },
        output: { type: "string", short: "o" },
        title: { type: "string" },
        id: { type: "string" },
        "no-color": { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    process.stderr.write(
      formatCliError(
        "import",
        `${error instanceof Error ? error.message : String(error)}`,
        errorStyle(args),
      ),
    );
    return 1;
  }

  const { values, positionals } = parsed;
  if (values.help) {
    process.stdout.write(`${IMPORT_USAGE}\n`);
    return 0;
  }
  const [input] = positionals;
  if (input === undefined || positionals.length > 1) {
    process.stderr.write(`${IMPORT_USAGE}\n`);
    return 1;
  }
  const to = values.to;
  if (to !== undefined && to !== "json" && to !== "md") {
    process.stderr.write(formatCliError("import", `--to must be "json" or "md"`, errorStyle(args)));
    return 1;
  }
  return runImport(input, {
    to,
    output: values.output,
    title: values.title,
    id: values.id,
    style: stylerFor(process.stderr, values["no-color"]),
  });
}

async function runExportCommand(args: readonly string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      allowPositionals: true,
      options: {
        format: { type: "string", short: "f" },
        output: { type: "string", short: "o" },
        "no-color": { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    process.stderr.write(
      formatCliError(
        "export",
        `${error instanceof Error ? error.message : String(error)}`,
        errorStyle(args),
      ),
    );
    return 1;
  }

  const { values, positionals } = parsed;
  if (values.help) {
    process.stdout.write(`${EXPORT_USAGE}\n`);
    return 0;
  }
  const [input] = positionals;
  if (input === undefined || positionals.length > 1) {
    process.stderr.write(`${EXPORT_USAGE}\n`);
    return 1;
  }
  const format = values.format;
  if (format !== "csv" && format !== "qti" && format !== "scorm") {
    process.stderr.write(
      formatCliError(
        "export",
        `--format is required and must be "csv", "qti", or "scorm"`,
        errorStyle(args),
      ),
    );
    return 1;
  }
  return runExport(input, {
    format,
    output: values.output,
    style: stylerFor(process.stderr, values["no-color"]),
  });
}

/** Dispatches a CLI invocation and returns the process exit code. */
async function main(argv: readonly string[]): Promise<number> {
  const [command] = argv;

  if (command === undefined || command === "-h" || command === "--help") {
    process.stdout.write(USAGE);
    return 0;
  }

  if (command === "-v" || command === "--version") {
    process.stdout.write(`wqf ${VERSION}\n`);
    return 0;
  }

  switch (command) {
    case "validate":
      return runValidateCommand(argv.slice(1));
    case "convert":
      return runConvertCommand(argv.slice(1));
    case "import":
      return runImportCommand(argv.slice(1));
    case "export":
      return runExportCommand(argv.slice(1));
    case "build":
      return runBuildCommand(argv.slice(1));
    case "dev":
      return runDevCommand(argv.slice(1));
    case "init":
      return runInitCommand(argv.slice(1));
    default:
      process.stderr.write(
        `${errorStyle(argv).error("wqf:")} unknown command "${command}".\n\n${USAGE}`,
      );
      return 1;
  }
}

process.exitCode = await main(process.argv.slice(2));
