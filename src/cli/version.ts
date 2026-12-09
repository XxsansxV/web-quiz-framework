import { createRequire } from "node:module";

/**
 * CLI version, read at runtime so it always matches the installed package.
 * This module must stay at `src/cli/` depth so `../../package.json` resolves
 * both in development and in the bundled `bin/cli/index.js`.
 */
export const VERSION: string = (
  createRequire(import.meta.url)("../../package.json") as { version: string }
).version;
