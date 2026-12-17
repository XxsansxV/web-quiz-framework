import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startDevServer, type DevServerHandle } from "../../src/generator";

const quiz = {
  schemaVersion: "1.0",
  id: "dev-quiz",
  title: "Dev Quiz",
  questions: [{ id: "q1", type: "true-false", prompt: "Works?", correctAnswer: true }],
};

async function waitFor(check: () => Promise<boolean>, timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Timed out waiting for the dev server");
}

describe("startDevServer", () => {
  let dir: string;
  let server: DevServerHandle | undefined;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-dev-test-"));
    // A non-root basePath must not break local preview (B5).
    writeFileSync(
      join(dir, "quiz.config.json"),
      JSON.stringify({ quizzesDir: "./quizzes", basePath: "/repo/" }),
    );
    mkdirSync(join(dir, "quizzes"));
    writeFileSync(join(dir, "quizzes", "dev.json"), JSON.stringify(quiz));
  });

  afterEach(async () => {
    await server?.close();
    server = undefined;
    rmSync(dir, { recursive: true, force: true });
  });

  it("serves a root-based build from a temporary directory and cleans it up", async () => {
    server = await startDevServer({ cwd: dir, port: 4391 });
    const outDir = server.outDir;
    expect(outDir.startsWith(tmpdir())).toBe(true);
    // The production outDir is never written by dev (B4).
    expect(existsSync(join(dir, "dist"))).toBe(false);

    const page = await (await fetch("http://localhost:4391/quizzes/dev-quiz/index.html")).text();
    expect(page).toContain("__wqf_reload");
    const script = /<script type="module" src="([^"]+)"/.exec(page)?.[1] ?? "";
    expect(script.startsWith("/assets/")).toBe(true);
    expect((await fetch(`http://localhost:4391${script}`)).status).toBe(200);

    await server.close();
    server = undefined;
    expect(existsSync(outDir)).toBe(false);
  }, 60000);

  it("rebuilds after edits, including ones made during a build (B7)", async () => {
    server = await startDevServer({ cwd: dir, port: 4392 });
    const url = "http://localhost:4392/quizzes/dev-quiz/index.html";
    writeFileSync(join(dir, "quizzes", "dev.json"), JSON.stringify({ ...quiz, title: "First" }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    writeFileSync(join(dir, "quizzes", "dev.json"), JSON.stringify({ ...quiz, title: "Second" }));
    await waitFor(async () => (await (await fetch(url)).text()).includes("Second"));
  }, 60000);

  it("renders diagnostics with the formatter it is given", async () => {
    writeFileSync(join(dir, "quizzes", "dev.json"), "{ not json }");
    const written: string[] = [];
    const spy = vi.spyOn(process.stderr, "write").mockImplementation((text) => {
      written.push(String(text));
      return true;
    });
    try {
      await expect(
        startDevServer({
          cwd: dir,
          port: 0,
          formatDiagnostic: (diagnostic) => `CUSTOM ${diagnostic.code}`,
        }),
      ).rejects.toThrow("Initial build failed");
    } finally {
      spy.mockRestore();
    }
    expect(written.join("")).toContain("CUSTOM E_JSON_SYNTAX");
  });
});
