import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { convertQuizSource, runConvert } from "../../src/cli/commands/convert";
import { createStyler } from "../../src/cli/style";
import { parseQuizJson } from "../../src/parsers/json";
import { parseQuizMarkdown } from "../../src/parsers/markdown";

const markdownQuiz = [
  "---",
  'schemaVersion: "1.0"',
  "id: convert-demo",
  "title: Convert Demo",
  "---",
  "",
  "Intro text.",
  "",
  "## Pick one {#q1 type=single-choice}",
  "",
  "Which?",
  "",
  ":::options",
  "- [x] A",
  "- [ ] B",
  ":::",
].join("\n");

function parseJsonOrThrow(source: string) {
  const result = parseQuizJson(source);
  if (!result.ok) {
    throw new Error(JSON.stringify(result.diagnostics));
  }
  return result.quiz;
}

function parseMarkdownOrThrow(source: string) {
  const result = parseQuizMarkdown(source);
  if (!result.ok) {
    throw new Error(JSON.stringify(result.diagnostics));
  }
  return result.quiz;
}

describe("convertQuizSource", () => {
  it("converts Markdown to canonical JSON", () => {
    const result = convertQuizSource(markdownQuiz, ".md", "json");
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const quiz = parseJsonOrThrow(result.output);
    expect(quiz.id).toBe("convert-demo");
    expect(quiz.questions[0]?.type).toBe("single-choice");
  });

  it("converts canonical JSON to Markdown", () => {
    const quiz = parseMarkdownOrThrow(markdownQuiz);
    const result = convertQuizSource(JSON.stringify(quiz), ".json", "md");
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(parseMarkdownOrThrow(result.output)).toEqual(quiz);
  });

  it("rejects unsupported input extensions", () => {
    const result = convertQuizSource("hello", ".txt", "json");
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics[0]?.code).toBe("E_UNSUPPORTED_FILE");
  });

  it("returns parser diagnostics for invalid input", () => {
    const result = convertQuizSource("", ".md", "json");
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics.length).toBeGreaterThan(0);
  });
});

describe("runConvert", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-convert-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("writes converted output to a file", () => {
    const input = join(dir, "quiz.md");
    const output = join(dir, "quiz.json");
    writeFileSync(input, markdownQuiz);

    expect(runConvert(input, { to: "json", output })).toBe(0);
    const quiz = parseJsonOrThrow(readFileSync(output, "utf8"));
    expect(quiz.id).toBe("convert-demo");
  });

  it("writes converted output to the provided sink", () => {
    const input = join(dir, "quiz.md");
    writeFileSync(input, markdownQuiz);
    let buffer = "";

    expect(
      runConvert(input, {
        to: "json",
        write: (text) => {
          buffer += text;
        },
      }),
    ).toBe(0);
    expect(parseJsonOrThrow(buffer).id).toBe("convert-demo");
  });

  it("returns exit code 1 and diagnostics for invalid input", () => {
    const input = join(dir, "broken.json");
    writeFileSync(input, "{ not json }");
    let errors = "";

    expect(
      runConvert(input, {
        to: "md",
        writeError: (text) => {
          errors += text;
        },
      }),
    ).toBe(1);
    expect(errors).toContain("E_JSON_SYNTAX");
  });

  it("colors diagnostics on stderr when a color styler is given", () => {
    const input = join(dir, "broken.json");
    writeFileSync(input, "{ not json }");
    let errors = "";

    expect(
      runConvert(input, {
        to: "md",
        style: createStyler(true),
        writeError: (text) => {
          errors += text;
        },
      }),
    ).toBe(1);
    expect(errors).toContain("\u001b[");
  });

  it("leaves diagnostics plain without a styler", () => {
    const input = join(dir, "broken.json");
    writeFileSync(input, "{ not json }");
    let errors = "";

    runConvert(input, {
      to: "md",
      writeError: (text) => {
        errors += text;
      },
    });
    expect(errors).not.toContain("\u001b[");
  });

  it("never colors the converted quiz on stdout", () => {
    const input = join(dir, "quiz.md");
    writeFileSync(input, markdownQuiz);
    let content = "";

    expect(
      runConvert(input, {
        to: "json",
        style: createStyler(true),
        write: (text) => {
          content += text;
        },
      }),
    ).toBe(0);
    expect(content).not.toContain("\u001b[");
    expect(parseJsonOrThrow(content).id).toBe("convert-demo");
  });
});
