import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runInit } from "../../src/cli/commands/init";
import { parseQuizJson } from "../../src/parsers/json";
import { parseQuizMarkdown } from "../../src/parsers/markdown";

describe("wqf init", () => {
  let dir: string;
  let output: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-init-"));
    output = "";
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const write = (text: string): void => {
    output += text;
  };

  it("scaffolds a valid starter workspace", () => {
    expect(runInit(dir, { write })).toBe(0);
    expect(output).toContain("quiz.config.json");
    const config = JSON.parse(readFileSync(join(dir, "quiz.config.json"), "utf8")) as {
      quizzesDir: string;
    };
    expect(config.quizzesDir).toBe("./quizzes");

    const jsonQuiz = parseQuizJson(readFileSync(join(dir, "quizzes", "welcome.json"), "utf8"));
    expect(jsonQuiz.ok).toBe(true);

    const markdownQuiz = parseQuizMarkdown(
      readFileSync(join(dir, "quizzes", "welcome.md"), "utf8"),
    );
    expect(markdownQuiz.ok).toBe(true);

    expect(readFileSync(join(dir, "styles", "custom.css"), "utf8")).toContain("--wqf-accent");

    const packageJson = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(packageJson.scripts).toMatchObject({
      dev: "wqf dev",
      build: "wqf build",
      validate: "wqf validate quizzes/",
    });
    expect(packageJson.devDependencies["web-quiz-framework"]).toMatch(/^\^\d+\.\d+\.\d+$/);
    expect(readFileSync(join(dir, ".gitignore"), "utf8")).toContain("dist/");
  });

  it("never overwrites existing files", () => {
    runInit(dir, { write });
    const configPath = join(dir, "quiz.config.json");
    const original = readFileSync(configPath, "utf8");
    output = "";

    expect(runInit(dir, { write })).toBe(0);
    expect(readFileSync(configPath, "utf8")).toBe(original);
    expect(output).toContain("Skipped existing quiz.config.json");
    expect(output).toContain("0 created");
  });
});
