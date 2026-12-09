// @vitest-environment happy-dom
import type { JSX } from "preact";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { QuizProvider, useQuiz, useQuizContext, type UseQuizResult } from "../../src/client";
import { QuizSettingsSchema, type CompiledQuiz } from "../../src/schema";
import type { AttemptSummary, GradeResult } from "../../src/engine";

const quiz: CompiledQuiz = {
  schemaVersion: "1.0",
  id: "hook-quiz",
  slug: "hook-quiz",
  title: "Hook Quiz",
  description: "",
  tags: [],
  settings: QuizSettingsSchema.parse({}),
  questions: [
    {
      id: "q1",
      type: "single-choice",
      prompt: "<p>Pick one</p>",
      points: 1,
      tags: [],
      options: [
        { id: "a", text: "<p>A</p>" },
        { id: "b", text: "<p>B</p>" },
      ],
      correctOptionId: "a",
    },
    {
      id: "q2",
      type: "true-false",
      prompt: "<p>True?</p>",
      points: 1,
      tags: [],
      correctAnswer: true,
      labels: { true: "True", false: "False" },
    },
  ],
};

let container: HTMLDivElement;

beforeEach(() => {
  localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(async () => {
  await act(async () => {
    render(null, container);
  });
  container.remove();
});

let api: UseQuizResult | undefined;

function Harness(): JSX.Element {
  api = useQuiz({ quiz, persist: false });
  return <p>{api.answeredCount}</p>;
}

function Consumer(): JSX.Element {
  const context = useQuizContext();
  return <p>{context.questions.length}</p>;
}

describe("useQuiz", () => {
  it("exposes attempt state and actions", async () => {
    await act(async () => {
      render(<Harness />, container);
    });
    expect(api?.questions).toHaveLength(2);
    expect(api?.currentQuestion?.id).toBe("q1");

    await act(async () => {
      api?.setAnswer("q1", { type: "single-choice", selectedOptionId: "a" });
    });
    expect(api?.answers["q1"]).toEqual({ type: "single-choice", selectedOptionId: "a" });
    expect(api?.getResult("q1")).toBeUndefined();
    expect(api?.hasResult("q1")).toBe(false);

    let result: GradeResult | undefined;
    await act(async () => {
      result = api?.check("q1");
    });
    expect(result?.status).toBe("correct");
    expect(api?.getResult("q1")?.status).toBe("correct");
    expect(api?.hasResult("q1")).toBe(true);
    expect(api?.isLocked("q1")).toBe(true);

    await act(async () => {
      api?.next();
    });
    expect(api?.currentIndex).toBe(1);
    await act(async () => {
      api?.previous();
    });
    expect(api?.currentIndex).toBe(0);

    await act(async () => {
      api?.setFeedbackMode("deferred");
    });
    expect(api?.feedbackMode).toBe("deferred");

    let summary: AttemptSummary | undefined;
    await act(async () => {
      summary = api?.finish();
    });
    expect(summary?.percentage).toBe(50);
    expect(api?.isComplete).toBe(true);

    await act(async () => {
      api?.retry("fixed-seed");
    });
    expect(api?.isComplete).toBe(false);
    expect(api?.answers).toEqual({});
  });

  it("keeps navigation within bounds", async () => {
    await act(async () => {
      render(<Harness />, container);
    });
    await act(async () => {
      api?.goTo(99);
    });
    expect(api?.currentIndex).toBe(1);
    await act(async () => {
      api?.goTo(-5);
    });
    expect(api?.currentIndex).toBe(0);
  });
});

describe("QuizProvider", () => {
  it("shares quiz state through context", async () => {
    await act(async () => {
      render(
        <QuizProvider quiz={quiz} persist={false}>
          <Consumer />
        </QuizProvider>,
        container,
      );
    });
    expect(container.textContent).toBe("2");
  });

  it("throws when used outside a provider", () => {
    expect(() => render(<Consumer />, container)).toThrow("QuizProvider");
  });
});
