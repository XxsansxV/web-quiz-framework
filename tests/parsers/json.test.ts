import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseQuizJson } from "../../src/parsers/json";

const fixtureSource = readFileSync(
  new URL("../fixtures/valid-all-types.json", import.meta.url),
  "utf8",
);

function minimalQuiz(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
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
    ...overrides,
  };
}

describe("parseQuizJson", () => {
  it("parses a valid quiz and applies defaults", () => {
    const result = parseQuizJson(fixtureSource, { file: "tests/fixtures/valid-all-types.json" });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.quiz.questions).toHaveLength(7);
    expect(result.diagnostics).toEqual([]);
  });

  it("reports a JSON syntax error with line and column", () => {
    const result = parseQuizJson('{\n  "a": 1,\n  "b":\n}', { file: "broken.json" });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    const [diagnostic] = result.diagnostics;
    expect(diagnostic?.code).toBe("E_JSON_SYNTAX");
    expect(diagnostic?.file).toBe("broken.json");
    expect(diagnostic?.line).toBe(4);
    expect(diagnostic?.column).toBe(1);
  });

  it("reports schema errors with a JSON path", () => {
    const source = JSON.stringify(
      minimalQuiz({
        questions: [
          {
            id: "q1",
            type: "single-choice",
            prompt: "Pick one",
            options: [{ id: "a", text: "A" }],
            correctOptionId: "a",
          },
        ],
      }),
    );
    const result = parseQuizJson(source, { file: "quiz.json" });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    const diagnostic = result.diagnostics.find((entry) => entry.path === "questions[0].options");
    expect(diagnostic?.code).toBe("E_TOO_SMALL");
    expect(diagnostic?.file).toBe("quiz.json");
  });

  it("reports custom refinement codes with their path", () => {
    const question = minimalQuiz();
    const questions = (question["questions"] as Record<string, unknown>[])[0];
    const source = JSON.stringify(
      minimalQuiz({
        questions: [questions, { ...questions, prompt: "Again" }],
      }),
    );
    const result = parseQuizJson(source);
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    const diagnostic = result.diagnostics.find((entry) => entry.code === "E_DUPLICATE_QUESTION_ID");
    expect(diagnostic?.path).toBe("questions[1].id");
  });

  it("reports a root-level type error without a path", () => {
    const result = parseQuizJson("[]");
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics[0]?.code).toBe("E_INVALID_TYPE");
    expect(result.diagnostics[0]?.path).toBeUndefined();
  });
});
