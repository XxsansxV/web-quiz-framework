import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build, type Rollup } from "vite";
import { describe, expect, it } from "vitest";

/**
 * Guards what the browser downloads. A single runtime import of the Zod
 * schema from src/engine or src/client once tripled the shared chunk
 * (45 KB → 147 KB minified), so the bundle is checked here, not by eye.
 */

const root = fileURLToPath(new URL("../../", import.meta.url));

/** Gzipped JavaScript budgets per page, entry chunk plus everything it imports. */
// quiz was 36 KB until Phase 7 added the answer-key join, QuizGrader, and integrity mode,
// and 40 KB until the Material Expressive redesign (spring motion, drag physics).
// Both grew by 1 KB with keyboard shortcuts (catalog 22, quiz 42): the shortcuts
// dialog, and its messages in the one shared catalogue.
// quiz was 43 KB until the password gate.
const BUDGET_GZIP_BYTES = { catalog: 23 * 1024, quiz: 44 * 1024 } as const;

/** Schema modules that construct Zod schemas when loaded. */
const ZOD_SCHEMA_MODULE = /\/src\/schema\/(index|quiz|questions|config)\.ts$/;

async function buildClient(): Promise<Rollup.OutputChunk[]> {
  const output = await build({
    configFile: false,
    root,
    logLevel: "silent",
    build: {
      write: false,
      rollupOptions: {
        input: {
          catalog: `${root}src/client/entries/catalog.tsx`,
          quiz: `${root}src/client/entries/quiz.tsx`,
        },
      },
    },
  });
  const results = Array.isArray(output) ? output : [output];
  return results
    .flatMap((result) => ("output" in result ? result.output : []))
    .filter((item): item is Rollup.OutputChunk => item.type === "chunk");
}

function pageBytes(chunks: Rollup.OutputChunk[], entry: string): number {
  const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const start = chunks.find((chunk) => chunk.isEntry && chunk.name === entry);
  expect(start, `entry chunk "${entry}"`).toBeDefined();
  const seen = new Set<string>();
  const queue = start === undefined ? [] : [start.fileName];
  let total = 0;
  while (queue.length > 0) {
    const fileName = queue.pop() ?? "";
    const chunk = byFile.get(fileName);
    if (seen.has(fileName) || chunk === undefined) {
      continue;
    }
    seen.add(fileName);
    total += gzipSync(chunk.code).length;
    queue.push(...chunk.imports);
  }
  return total;
}

describe("client bundle", () => {
  it("keeps Zod and the Zod schema modules out of the browser", async () => {
    const chunks = await buildClient();
    const modules = chunks.flatMap((chunk) => Object.keys(chunk.modules));
    expect(modules.length).toBeGreaterThan(0);
    expect(modules.filter((id) => id.includes("/node_modules/zod/"))).toEqual([]);
    expect(modules.filter((id) => ZOD_SCHEMA_MODULE.test(id))).toEqual([]);

    for (const page of ["catalog", "quiz"] as const) {
      const bytes = pageBytes(chunks, page);
      expect(
        bytes,
        `${page} page JS is ${(bytes / 1024).toFixed(1)} KB gzipped`,
      ).toBeLessThanOrEqual(BUDGET_GZIP_BYTES[page]);
    }
  }, 120_000);
});
