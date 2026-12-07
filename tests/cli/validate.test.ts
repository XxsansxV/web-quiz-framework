import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runValidate, validatePaths } from "../../src/cli/commands/validate";

const validQuiz = JSON.stringify({
  schemaVersion: "1.0",
  id: "test-quiz",
  title: "Test Quiz",
  questions: [
    {
      id: "q1",
      type: "single-choice",
      prompt: "Pick one",
      options: [
        { id: "a", text: "A" },
        { id: "b", text: "B" },
      ],
      correctOptionId: "a",
    },
  ],
});

const invalidQuiz = JSON.stringify({
  schemaVersion: "1.0",
  id: "test-quiz",
  title: "Test Quiz",
  questions: [],
});

function capture(): { write: (text: string) => void; output: () => string } {
  let buffer = "";
  return {
    write: (text) => {
      buffer += text;
    },
    output: () => buffer,
  };
}

describe("wqf validate", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-validate-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("accepts a valid JSON quiz", () => {
    const file = join(dir, "quiz.json");
    writeFileSync(file, validQuiz);
    const report = validatePaths([file]);
    expect(report.valid).toBe(true);
    expect(report.files).toBe(1);
    expect(report.diagnostics).toEqual([]);
  });

  it("rejects a schema-invalid quiz with a path", () => {
    const file = join(dir, "quiz.json");
    writeFileSync(file, invalidQuiz);
    const report = validatePaths([file]);
    expect(report.valid).toBe(false);
    expect(report.diagnostics[0]?.path).toBe("questions");
  });

  it("rejects malformed JSON with line information", () => {
    const file = join(dir, "broken.json");
    writeFileSync(file, '{ "schemaVersion": "1.0", ');
    const report = validatePaths([file]);
    expect(report.valid).toBe(false);
    expect(report.diagnostics[0]?.code).toBe("E_JSON_SYNTAX");
    expect(report.diagnostics[0]?.line).toBe(1);
  });

  it("discovers quizzes recursively in a directory", () => {
    mkdirSync(join(dir, "nested", "deeper"), { recursive: true });
    writeFileSync(join(dir, "nested", "deeper", "quiz.json"), validQuiz);
    const report = validatePaths([dir]);
    expect(report.valid).toBe(true);
    expect(report.files).toBe(1);
  });

  it("reports a missing path", () => {
    const report = validatePaths([join(dir, "nope.json")]);
    expect(report.valid).toBe(false);
    expect(report.diagnostics[0]?.code).toBe("E_PATH_NOT_FOUND");
  });

  it("errors on an explicitly passed Markdown file until Phase 2", () => {
    const file = join(dir, "quiz.md");
    writeFileSync(file, "# Quiz");
    const report = validatePaths([file]);
    expect(report.valid).toBe(false);
    expect(report.diagnostics[0]?.code).toBe("E_UNSUPPORTED_FORMAT");
  });

  it("warns about Markdown files discovered in a directory", () => {
    writeFileSync(join(dir, "quiz.json"), validQuiz);
    writeFileSync(join(dir, "notes.md"), "# Notes");
    const report = validatePaths([dir]);
    expect(report.valid).toBe(true);
    expect(report.diagnostics[0]?.severity).toBe("warning");
    expect(report.diagnostics[0]?.code).toBe("W_UNSUPPORTED_FORMAT");
  });

  it("errors when no paths are provided", () => {
    const report = validatePaths([]);
    expect(report.valid).toBe(false);
    expect(report.diagnostics[0]?.code).toBe("E_NO_INPUT");
  });

  it("returns exit code 0 for valid input", () => {
    const file = join(dir, "quiz.json");
    writeFileSync(file, validQuiz);
    const sink = capture();
    expect(runValidate([file], { write: sink.write })).toBe(0);
    expect(sink.output()).toContain("1 quiz file(s) valid.");
  });

  it("returns exit code 1 for invalid input", () => {
    const file = join(dir, "quiz.json");
    writeFileSync(file, invalidQuiz);
    const sink = capture();
    expect(runValidate([file], { write: sink.write })).toBe(1);
    expect(sink.output()).toContain("error(s)");
  });

  it("emits a machine-readable JSON report", () => {
    const file = join(dir, "quiz.json");
    writeFileSync(file, validQuiz);
    const sink = capture();
    expect(runValidate([file], { format: "json", write: sink.write })).toBe(0);
    const report = JSON.parse(sink.output()) as {
      valid: boolean;
      files: number;
      diagnostics: unknown[];
    };
    expect(report.valid).toBe(true);
    expect(report.files).toBe(1);
    expect(report.diagnostics).toEqual([]);
  });
});
