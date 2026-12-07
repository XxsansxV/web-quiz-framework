import { buildSite } from "../../generator";
import { formatDiagnostic } from "../../parsers/diagnostics";

export interface BuildCommandOptions {
  configPath?: string;
  outDir?: string;
  basePath?: string;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
}

/** Runs `wqf build` and returns the process exit code. */
export async function runBuild(options: BuildCommandOptions = {}): Promise<number> {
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

  const result = await buildSite({
    configPath: options.configPath,
    outDir: options.outDir,
    basePath: options.basePath,
  });
  for (const diagnostic of result.diagnostics) {
    writeError(`${formatDiagnostic(diagnostic)}\n`);
  }
  if (!result.ok) {
    return 1;
  }
  write(`Built ${result.quizzes} quiz(zes) into ${result.outDir}\n`);
  return 0;
}
