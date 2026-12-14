// @vitest-environment happy-dom
import type { JSX } from "preact";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createLocalGrader,
  QuizProvider,
  useQuiz,
  useQuizContext,
  type QuizEvent,
  type QuizGrader,
  type UseQuizResult,
} from "../../src/client";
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
      result = await api?.check("q1");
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
      summary = await api?.finish();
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

describe("useQuiz with a custom grader", () => {
  it("waits for a slow grader and reports attempt events", async () => {
    const local = createLocalGrader(quiz);
    const pending: (() => void)[] = [];
    const slow: QuizGrader = {
      local: false,
      check: (session, questionId) =>
        new Promise((resolve) => {
          pending.push(() => void local.check(session, questionId).then(resolve));
        }),
      submit: (session) =>
        new Promise((resolve) => {
          pending.push(() => void local.submit(session).then(resolve));
        }),
    };
    const events: QuizEvent[] = [];
    let slowApi: UseQuizResult | undefined;
    function SlowHarness(): JSX.Element {
      slowApi = useQuiz({
        quiz,
        persist: false,
        grader: slow,
        onEvent: (event) => events.push(event),
      });
      return <p>{slowApi.answeredCount}</p>;
    }
    await act(async () => {
      render(<SlowHarness />, container);
    });
    expect(events.map((event) => event.type)).toEqual(["attempt-start"]);

    let checking: Promise<GradeResult> | undefined;
    await act(async () => {
      checking = slowApi?.check("q1", { type: "single-choice", selectedOptionId: "a" });
    });
    expect(slowApi?.grading).toBe(true);
    expect(slowApi?.getResult("q1")).toBeUndefined();
    await act(async () => {
      pending.shift()?.();
      await checking;
    });
    expect(slowApi?.grading).toBe(false);
    expect(slowApi?.getResult("q1")?.status).toBe("correct");

    let finishing: Promise<AttemptSummary> | undefined;
    await act(async () => {
      finishing = slowApi?.finish();
    });
    expect(slowApi?.isComplete).toBe(false);
    await act(async () => {
      pending.shift()?.();
      await finishing;
    });
    expect(slowApi?.isComplete).toBe(true);
    expect(slowApi?.score.percentage).toBe(50);
    expect(events.map((event) => event.type)).toEqual([
      "attempt-start",
      "answer-checked",
      "attempt-finish",
    ]);
  });

  it("dispatches page events with a versioned detail", async () => {
    const { dispatchQuizEvent } = await import("../../src/client/events");
    const seen: unknown[] = [];
    const listener = (event: Event): void => {
      seen.push((event as CustomEvent).detail);
    };
    document.addEventListener("wqf:answer-checked", listener);
    dispatchQuizEvent({
      type: "answer-checked",
      quiz: "hook-quiz",
      result: {
        questionId: "q1",
        type: "single-choice",
        status: "correct",
        points: 1,
        maxPoints: 1,
      },
    });
    document.removeEventListener("wqf:answer-checked", listener);
    expect(seen).toEqual([expect.objectContaining({ version: 1, type: "answer-checked" })]);
  });
});
