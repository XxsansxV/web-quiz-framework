import { startDevServer } from "../../generator";
import { formatCliError, formatDiagnosticStyled } from "../format";
import { plainStyler, type Styler } from "../style";

export interface DevCommandOptions {
  configPath?: string;
  outDir?: string;
  basePath?: string;
  port?: number;
  allowExternalResources?: boolean;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
  /** Styles diagnostics and errors on stderr; defaults to plain text. */
  style?: Styler;
}

/** Runs `wqf dev` until the process is interrupted. */
export async function runDev(options: DevCommandOptions = {}): Promise<number> {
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

  let server;
  try {
    server = await startDevServer({
      configPath: options.configPath,
      outDir: options.outDir,
      basePath: options.basePath,
      port: options.port,
      allowExternalResources: options.allowExternalResources,
      formatDiagnostic: (diagnostic) => formatDiagnosticStyled(diagnostic, style),
    });
  } catch (error) {
    writeError(
      formatCliError("dev", error instanceof Error ? error.message : String(error), style),
    );
    return 1;
  }

  write(`Dev server running at http://localhost:${server.port}\n`);
  await new Promise<void>((resolve) => {
    const shutdown = (): void => {
      void server.close().then(resolve);
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  });
  return 0;
}
