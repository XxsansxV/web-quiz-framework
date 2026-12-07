#!/usr/bin/env node
import { parseArgs } from "node:util";
import { runValidate } from "./commands/validate";

const VERSION = "0.1.0";

const USAGE = `wqf - web-quiz-framework CLI

Usage:
  wqf <command> [options]

Commands:
  validate <paths...>   Validate .json quiz files (--format text|json)
  convert <input>       Convert between quiz formats (--to json|md)
  build                 Build the static quiz site
  dev                   Start the local development server
  init [dir]            Scaffold a starter quiz workspace

Options:
  -h, --help            Show this help
  -v, --version         Show the CLI version
`;

const VALIDATE_USAGE = "Usage: wqf validate <paths...> [--format text|json]";

function runValidateCommand(args: readonly string[]): number {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...args],
      allowPositionals: true,
      options: {
        format: { type: "string", short: "f", default: "text" },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (error) {
    process.stderr.write(
      `wqf validate: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    return 1;
  }

  const { values, positionals } = parsed;
  if (values.help) {
    process.stdout.write(`${VALIDATE_USAGE}\n`);
    return 0;
  }
  if (values.format !== "text" && values.format !== "json") {
    process.stderr.write('wqf validate: --format must be "text" or "json"\n');
    return 1;
  }
  if (positionals.length === 0) {
    process.stderr.write(`${VALIDATE_USAGE}\n`);
    return 1;
  }

  return runValidate(positionals, { format: values.format });
}

/** Dispatches a CLI invocation and returns the process exit code. */
function main(argv: readonly string[]): number {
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
    case "build":
    case "dev":
    case "init":
      process.stderr.write(`wqf: "${command}" is not implemented yet (see docs/PLAN.md).\n`);
      return 1;
    default:
      process.stderr.write(`wqf: unknown command "${command}".\n\n${USAGE}`);
      return 1;
  }
}

process.exitCode = main(process.argv.slice(2));
