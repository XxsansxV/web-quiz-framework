import { buildSite } from "../../generator";
import { formatDiagnosticStyled } from "../format";
import { plainStyler, type Styler } from "../style";

export interface BuildCommandOptions {
  configPath?: string;
  outDir?: string;
  basePath?: string;
  allowExternalResources?: boolean;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
  style?: Styler;
}

/** Runs `wqf build` and returns the process exit code. */
export async function runBuild(options: BuildCommandOptions = {}): Promise<number> {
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

  const result = await buildSite({
    configPath: options.configPath,
    outDir: options.outDir,
    basePath: options.basePath,
    allowExternalResources: options.allowExternalResources,
  });
  for (const diagnostic of result.diagnostics) {
    writeError(`${formatDiagnosticStyled(diagnostic, style)}\n`);
  }
  if (!result.ok) {
    return 1;
  }
  write(`Built ${result.quizzes} quiz(zes) into ${result.outDir}\n`);
  return 0;
}
