import { mkdtempSync, rmSync, watch, type FSWatcher } from "node:fs";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { preview as vitePreview, type Plugin } from "vite";
import { isInsideDirectory, MEDIA_EXTENSIONS } from "../content";
import { formatDiagnostic, type Diagnostic } from "../parsers/diagnostics";
import { buildSite, createBuildCache, type BuildOptions } from "./build";
import { FRAMEWORK_ROOT, hasClientSources, invalidateClientCache } from "./client-assets";

export interface DevOptions extends BuildOptions {
  port?: number;
  /**
   * Renders a diagnostic for the terminal; defaults to the plain
   * `formatDiagnostic`. The CLI passes a styled one, so the generator never
   * needs to know about terminal colors.
   */
  formatDiagnostic?: (diagnostic: Diagnostic) => string;
}

export interface DevServerHandle {
  port: number;
  /** Where the dev build is written (a temporary directory unless `outDir` was given). */
  outDir: string;
  close(): Promise<void>;
}

/** Files whose changes trigger a rebuild. */
const WATCHED_EXTENSIONS = new Set([
  ".json",
  ".md",
  ".css",
  ".ts",
  ".tsx",
  ".html",
  ".woff2",
  ".woff",
  ...MEDIA_EXTENSIONS,
]);

const IGNORED_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  "test-results",
  "playwright-report",
  "coverage",
]);

/**
 * Builds once, serves the output with Vite's preview server, then rebuilds on
 * quiz/config/CSS/media changes and reloads connected browsers over SSE.
 *
 * Dev output goes to a temporary directory (never the production `outDir`, so
 * the live-reload script cannot end up in a deployed build) and is always
 * built for base path `/`, because the preview server serves it from the root.
 */
export async function startDevServer(options: DevOptions = {}): Promise<DevServerHandle> {
  const cwd = options.cwd ?? process.cwd();
  const port = options.port ?? 4173;
  const render = options.formatDiagnostic ?? formatDiagnostic;
  const temporaryOutDir =
    options.outDir === undefined ? mkdtempSync(join(tmpdir(), "wqf-dev-")) : undefined;
  // Rebuilds reuse unchanged quizzes and the client bundle (see onChange).
  const cache = createBuildCache();
  const buildOptions: BuildOptions = {
    ...options,
    cwd,
    outDir: temporaryOutDir ?? options.outDir,
    basePath: "/",
    liveReload: true,
    cache,
  };
  const removeTemporaryOutDir = (): void => {
    invalidateClientCache(cache);
    if (temporaryOutDir !== undefined) {
      rmSync(temporaryOutDir, { recursive: true, force: true });
    }
  };

  let result = await buildSite(buildOptions);
  for (const diagnostic of result.diagnostics) {
    process.stderr.write(`${render(diagnostic)}\n`);
  }
  if (!result.ok) {
    removeTemporaryOutDir();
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

  let timer: ReturnType<typeof setTimeout> | undefined;
  let building = false;
  /** A change arrived while a build was running; build again afterwards. */
  let pending = false;
  const runBuild = async (): Promise<void> => {
    if (building) {
      pending = true;
      return;
    }
    building = true;
    try {
      do {
        pending = false;
        result = await buildSite(buildOptions);
        for (const diagnostic of result.diagnostics) {
          process.stderr.write(`${render(diagnostic)}\n`);
        }
      } while (pending);
      if (result.ok) {
        for (const client of clients) {
          client.write("data: reload\n\n");
        }
      }
    } finally {
      building = false;
    }
  };
  const rebuild = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      void runBuild();
    }, 150);
  };

  const onChange = (root: string, filename: string | Buffer | null): void => {
    if (filename === null) {
      return;
    }
    const path = resolve(root, String(filename));
    if (isInsideDirectory(result.outDir, path)) {
      return;
    }
    const segments = String(filename).split(/[\\/]/);
    if (segments.some((segment) => IGNORED_DIRECTORIES.has(segment))) {
      return;
    }
    const extension = path.slice(path.lastIndexOf(".")).toLowerCase();
    if (!WATCHED_EXTENSIONS.has(extension)) {
      return;
    }
    if (frameworkSources !== undefined && isInsideDirectory(frameworkSources, path)) {
      // Framework code changed: the client bundle and compiled content may differ.
      invalidateClientCache(cache);
      cache.compiled.clear();
    } else if (MEDIA_EXTENSIONS.has(extension)) {
      // Compiled quizzes embed hashed media paths, which the cache key does not cover.
      cache.compiled.clear();
    }
    // Quiz files (.json/.md) need nothing here: a changed source misses the cache.
    rebuild();
  };

  // Watch the working directory plus the config and quizzes directories when
  // they live elsewhere.
  const configDir = dirname(resolve(cwd, options.configPath ?? "quiz.config.json"));
  // In a framework checkout, also watch its sources (client and compiler).
  const frameworkSources = hasClientSources() ? join(FRAMEWORK_ROOT, "src") : undefined;
  const roots: string[] = [];
  for (const dir of [cwd, configDir, result.quizzesDir, frameworkSources]) {
    if (dir !== undefined && !roots.some((root) => isInsideDirectory(root, dir))) {
      roots.push(dir);
    }
  }
  const watchers: FSWatcher[] = [];
  for (const root of roots) {
    try {
      watchers.push(
        watch(root, { recursive: true }, (_event, filename) => onChange(root, filename)),
      );
    } catch (error) {
      process.stderr.write(
        `wqf dev: cannot watch ${root} (${error instanceof Error ? error.message : String(error)}); press Ctrl+C and restart after edits.\n`,
      );
    }
  }

  return {
    port,
    outDir: result.outDir,
    close: async () => {
      for (const watcher of watchers) {
        watcher.close();
      }
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      for (const client of clients) {
        client.end();
      }
      await server.close();
      removeTemporaryOutDir();
    },
  };
}
