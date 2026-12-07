import { startDevServer } from "../../generator";

export interface DevCommandOptions {
  configPath?: string;
  outDir?: string;
  basePath?: string;
  port?: number;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
}

/** Runs `wqf dev` until the process is interrupted. */
export async function runDev(options: DevCommandOptions = {}): Promise<number> {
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
    });
  } catch (error) {
    writeError(`wqf dev: ${error instanceof Error ? error.message : String(error)}\n`);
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
