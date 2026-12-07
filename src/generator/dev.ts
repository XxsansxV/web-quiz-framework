import { watch, type FSWatcher } from "node:fs";
import type { ServerResponse } from "node:http";
import { basename, dirname, relative } from "node:path";
import { preview as vitePreview, type Plugin } from "vite";
import { formatDiagnostic } from "../parsers/diagnostics";
import { buildSite, type BuildOptions } from "./build";

export interface DevOptions extends BuildOptions {
  port?: number;
}

export interface DevServerHandle {
  port: number;
  close(): Promise<void>;
}

/**
 * Builds once, serves the output with Vite's preview server, then rebuilds on
 * quiz/config/CSS changes and reloads connected browsers over SSE.
 */
export async function startDevServer(options: DevOptions = {}): Promise<DevServerHandle> {
  const cwd = options.cwd ?? process.cwd();
  const port = options.port ?? 4173;

  let result = await buildSite({ ...options, cwd, liveReload: true });
  for (const diagnostic of result.diagnostics) {
    process.stderr.write(`${formatDiagnostic(diagnostic)}\n`);
  }
  if (!result.ok) {
    throw new Error("Initial build failed; fix the errors above and run `wqf dev` again.");
  }

  const clients = new Set<ServerResponse>();
  const reloadPlugin: Plugin = {
    name: "wqf-live-reload",
    configurePreviewServer(server) {
      server.middlewares.use("/__wqf_reload", (request, response) => {
        response.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        response.write("\n");
        clients.add(response);
        request.on("close", () => clients.delete(response));
      });
    },
  };

  const server = await vitePreview({
    configFile: false,
    root: dirname(result.outDir),
    // `preview` serves `build.outDir` relative to root.
    build: { outDir: basename(result.outDir) },
    logLevel: "info",
    preview: { port, host: "localhost" },
    plugins: [reloadPlugin],
  });

  const outDirRelative = relative(cwd, result.outDir);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let building = false;
  const rebuild = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      void (async () => {
        if (building) {
          return;
        }
        building = true;
        try {
          result = await buildSite({ ...options, cwd, liveReload: true });
          for (const diagnostic of result.diagnostics) {
            process.stderr.write(`${formatDiagnostic(diagnostic)}\n`);
          }
          if (result.ok) {
            for (const client of clients) {
              client.write("data: reload\n\n");
            }
          }
        } finally {
          building = false;
        }
      })();
    }, 150);
  };

  let watcher: FSWatcher | undefined;
  try {
    watcher = watch(cwd, { recursive: true }, (_event, filename) => {
      if (filename === null) {
        return;
      }
      const path = String(filename);
      if (
        path.startsWith("node_modules") ||
        path.startsWith(".git") ||
        path.startsWith("test-results") ||
        path.startsWith("playwright-report") ||
        path.startsWith("coverage") ||
        (outDirRelative !== "" && path.startsWith(outDirRelative))
      ) {
        return;
      }
      if (/\.(?:json|md|css|tsx?|html)$/i.test(path)) {
        rebuild();
      }
    });
  } catch (error) {
    process.stderr.write(
      `wqf dev: file watching unavailable (${error instanceof Error ? error.message : String(error)}); press Ctrl+C and restart after edits.\n`,
    );
  }

  return {
    port,
    close: async () => {
      watcher?.close();
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      await server.close();
    },
  };
}
