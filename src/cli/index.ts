#!/usr/bin/env node

const COMMANDS = ["validate", "convert", "build", "dev", "init"] as const;

const VERSION = "0.1.0";

const USAGE = `wqf - web-quiz-framework CLI

Usage:
  wqf <command> [options]

Commands:
  validate <paths...>   Validate .json and .md quiz files
  convert <input>       Convert between quiz formats (--to json|md)
  build                 Build the static quiz site
  dev                   Start the local development server
  init [dir]            Scaffold a starter quiz workspace

Options:
  -h, --help            Show this help
  -v, --version         Show the CLI version
`;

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

  if ((COMMANDS as readonly string[]).includes(command)) {
    process.stderr.write(`wqf: "${command}" is not implemented yet (see docs/PLAN.md).\n`);
    return 1;
  }

  process.stderr.write(`wqf: unknown command "${command}".\n\n${USAGE}`);
  return 1;
}

process.exitCode = main(process.argv.slice(2));
