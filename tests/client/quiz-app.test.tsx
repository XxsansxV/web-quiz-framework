// @vitest-environment happy-dom
import type { JSX } from "preact";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { QuizApp } from "../../src/client/components/QuizApp";
import { FlashcardApp } from "../../src/client/components/FlashcardApp";
import { QuestionView } from "../../src/client/components/questions";
import type { Answer } from "../../src/engine";
import { QuizSettingsSchema, type CompiledQuiz } from "../../src/schema";
import { completeSession, createSession, setAnswer } from "../../src/engine";
import { computeContentHash, loadAttemptHistory, saveProgress } from "../../src/client/storage";
import { ResultsView } from "../../src/client/components/ResultsView";

const quiz: CompiledQuiz = {
  schemaVersion: "1.0",
  id: "interaction-quiz",
  slug: "interaction-quiz",
  title: "Interaction Quiz",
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
      type: "ordering",
      prompt: "<p>Order these</p>",
      points: 2,
      tags: [],
      items: [
        { id: "a", text: "A" },
        { id: "b", text: "B" },
        { id: "c", text: "C" },
        { id: "d", text: "D" },
      ],
      scoring: "partial",
    },
    {
      id: "q3",
      type: "short-answer",
      prompt: "<p>Type it</p>",
      points: 1,
      tags: [],
      acceptedAnswers: ["x"],
      caseSensitive: false,
      trimWhitespace: true,
      normalizeWhitespace: true,
    },
    {
      id: "q4",
      type: "matching",
      prompt: "<p>Match these</p>",
      points: 2,
      tags: [],
      pairs: [
        { id: "p1", left: "L1", right: "R1" },
        { id: "p2", left: "L2", right: "R2" },
      ],
      distractors: [],
      scoring: "partial",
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

async function mount(element: JSX.Element): Promise<void> {
  await act(async () => {
    render(element, container);
  });
}

function buttonByText(text: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === text,
  );
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.click();
  });
}

/** Opens the settings menu if needed and selects a feedback mode radio. */
async function setFeedbackMode(mode: "Immediate" | "Deferred"): Promise<void> {
  if (container.querySelector("#wqf-settings-panel") === null) {
    const settings = container.querySelector<HTMLButtonElement>('button[aria-label="Settings"]');
    if (settings !== null) {
      await click(settings);
    }
  }
  const radios = container.querySelectorAll<HTMLInputElement>('input[name="wqf-feedback-mode"]');
  const radio = mode === "Immediate" ? radios[0] : radios[1];
  if (radio !== undefined) {
    await act(async () => {
      radio.click();
    });
  }
}

describe("QuizApp interactions", () => {
  it("checks an answer in immediate mode and shows feedback", async () => {
    await mount(<QuizApp quiz={quiz} />);
    const radio = container.querySelector<HTMLInputElement>("#wqf-q1-a");
    expect(radio).not.toBeNull();
    await act(async () => {
      if (radio !== null) {
        radio.checked = true;
        radio.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });

    const check = buttonByText("Check answer");
    expect(check).toBeDefined();
    if (check !== undefined) {
      await click(check);
    }
    expect(container.querySelector(".wqf-feedback")?.textContent).toContain("Correct");
    expect(localStorage.getItem("wqf:progress:v1:interaction-quiz")).not.toBeNull();
  });

  it("switches feedback mode without losing the draft answer", async () => {
    await mount(<QuizApp quiz={quiz} />);
    const radio = container.querySelector<HTMLInputElement>("#wqf-q1-a");
    await act(async () => {
      if (radio !== null) {
        radio.checked = true;
        radio.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });

    await setFeedbackMode("Deferred");
    expect(container.querySelector<HTMLInputElement>("#wqf-q1-a")?.checked).toBe(true);
    expect(buttonByText("Check answer")).toBeUndefined();

    await setFeedbackMode("Immediate");
    expect(buttonByText("Check answer")).toBeDefined();
  });

  it("closes the settings dialog from the backdrop", async () => {
    await mount(<QuizApp quiz={quiz} />);
    const settings = container.querySelector<HTMLButtonElement>('button[aria-label="Settings"]');
    if (settings !== null) {
      await click(settings);
    }
    const dialog = container.querySelector<HTMLDialogElement>("#wqf-settings-panel");
    expect(dialog).not.toBeNull();
    await act(async () => {
      dialog?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector("#wqf-settings-panel")).toBeNull();
  });

  it("restores answers from localStorage after a remount", async () => {
    await mount(<QuizApp quiz={quiz} />);
    const radio = container.querySelector<HTMLInputElement>("#wqf-q1-a");
    await act(async () => {
      if (radio !== null) {
        radio.checked = true;
        radio.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });

    await act(async () => {
      render(null, container);
    });
    await mount(<QuizApp quiz={quiz} />);
    expect(container.querySelector<HTMLInputElement>("#wqf-q1-a")?.checked).toBe(true);
  });

  it("labels the intro action as Resume when an attempt is saved", async () => {
    const introQuiz: CompiledQuiz = { ...quiz, intro: "<p>Welcome</p>" };
    const contentHash = computeContentHash(introQuiz);
    const state = {
      ...createSession(introQuiz, { contentHash, seed: "resume" }),
      currentQuestionIndex: 1,
    };
    saveProgress(state);

    await mount(<QuizApp quiz={introQuiz} />);
    expect(buttonByText("Resume quiz")).toBeDefined();
    const startOver = buttonByText("Start over");
    expect(startOver).toBeDefined();
    if (startOver !== undefined) {
      await click(startOver);
    }
    expect(container.textContent).toContain("Question 1");
  });

  it("honors a per-quiz color scheme when no preference is saved", async () => {
    const darkQuiz: CompiledQuiz = {
      ...quiz,
      settings: { ...quiz.settings, colorScheme: "dark" },
    };
    await mount(<QuizApp quiz={darkQuiz} />);
    expect(document.documentElement.dataset["wqfColorScheme"]).toBe("dark");
  });
});

describe("question component interactions", () => {
  it("moves ordering items with the keyboard-accessible buttons", async () => {
    const question = quiz.questions[1];
    if (question?.type !== "ordering") {
      throw new Error("expected an ordering question");
    }
    let answer: Answer | undefined;
    await mount(
      <QuestionView
        question={question}
        answer={undefined}
        onChange={(next) => {
          answer = next;
        }}
        showCorrectAnswer={false}
        seed="test"
      />,
    );

    const downButtons = container.querySelectorAll<HTMLButtonElement>(
      ".wqf-ordering__button:nth-of-type(2)",
    );
    expect(downButtons.length).toBeGreaterThan(0);
    const firstDown = downButtons[0];
    if (firstDown !== undefined) {
      await click(firstDown);
    }
    expect(answer?.type).toBe("ordering");
    if (answer?.type === "ordering") {
      expect(answer.order).toHaveLength(4);
    }
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toContain("Moved");
  });

  it("checks a short answer with Enter", async () => {
    const question = quiz.questions[2];
    if (question?.type !== "short-answer") {
      throw new Error("expected a short-answer question");
    }
    let checked = false;
    await mount(
      <QuestionView
        question={question}
        answer={{ type: "short-answer", text: "x" }}
        onChange={() => {}}
        showCorrectAnswer={false}
        seed="test"
        onCheck={() => {
          checked = true;
        }}
      />,
    );
    const input = container.querySelector<HTMLInputElement>(".wqf-text-input");
    expect(input).not.toBeNull();
    await act(async () => {
      input?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(checked).toBe(true);
  });

  it("matches cards by selecting a left item then a right value", async () => {
    const question = quiz.questions[3];
    if (question?.type !== "matching") {
      throw new Error("expected a matching question");
    }
    let answer: Answer | undefined;
    await mount(
      <QuestionView
        question={question}
        answer={undefined}
        onChange={(next) => {
          answer = next;
        }}
        showCorrectAnswer={false}
        seed="test"
      />,
    );
    const left = container.querySelector<HTMLButtonElement>(".wqf-matching__card--left");
    const right = container.querySelector<HTMLButtonElement>(".wqf-matching__card--right");
    expect(left).not.toBeNull();
    expect(right).not.toBeNull();
    if (left !== null) {
      await click(left);
    }
    expect(left?.getAttribute("aria-pressed")).toBe("true");
    // Keyboard activation moves focus to the right column.
    expect(document.activeElement?.classList.contains("wqf-matching__card--right")).toBe(true);
    if (right !== null) {
      await click(right);
    }
    expect(answer?.type).toBe("matching");
    if (answer?.type === "matching") {
      expect(Object.keys(answer.matches)).toHaveLength(1);
    }
    // ... and back to the next unmatched left card.
    const leftCards = container.querySelectorAll(".wqf-matching__card--left");
    expect(document.activeElement).toBe(leftCards[1]);
  });

  it("supports the keyboard answering model", async () => {
    await mount(<QuizApp quiz={quiz} />);
    const first = container.querySelector<HTMLInputElement>("#wqf-q1-a");
    const second = container.querySelector<HTMLInputElement>("#wqf-q1-b");
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();

    first?.focus();
    await act(async () => {
      first?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    expect(document.activeElement).toBe(second);

    await act(async () => {
      second?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(second?.checked).toBe(true);

    // Enter never grades: checking is an explicit action on the button.
    await act(async () => {
      second?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(container.querySelector(".wqf-feedback")).toBeNull();
    const check = buttonByText("Check answer");
    expect(check).toBeDefined();
    if (check !== undefined) {
      await click(check);
    }
    expect(container.querySelector(".wqf-feedback")).not.toBeNull();

    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }),
      );
    });
    expect(container.textContent).toContain("Question 2");

    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true }),
      );
    });
    expect(container.textContent).toContain("Question 1");
  });

  it("reviews a flashcard and persists the schedule", async () => {
    await mount(<FlashcardApp quiz={quiz} onExit={() => {}} />);
    const showAnswer = buttonByText("Show answer");
    expect(showAnswer).toBeDefined();
    if (showAnswer !== undefined) {
      await click(showAnswer);
    }
    const good = [...container.querySelectorAll("button")].find((button) =>
      button.getAttribute("aria-label")?.startsWith("Good, next review in"),
    );
    expect(good).toBeDefined();
    if (good !== undefined) {
      await click(good);
    }
    expect(container.textContent).toContain("Card 2 of");
    expect(localStorage.getItem("wqf:srs:v1:interaction-quiz")).toContain("q1");
  });
});

describe("finishing and graded states", () => {
  it("turns Next into Finish on the last question and confirms unanswered questions", async () => {
    await mount(<QuizApp quiz={quiz} />);
    const navigatorItems = container.querySelectorAll<HTMLButtonElement>(".wqf-navigator__item");
    const last = navigatorItems[navigatorItems.length - 1];
    if (last !== undefined) {
      await click(last);
    }
    expect(buttonByText("Next question")).toBeUndefined();
    const finish = buttonByText("Finish quiz");
    expect(finish).toBeDefined();
    if (finish !== undefined) {
      await click(finish);
    }
    const dialog = document.querySelector(".wqf-confirm");
    expect(dialog?.textContent).toContain("4 questions are unanswered");
    const keepAnswering = buttonByText("Keep answering");
    if (keepAnswering !== undefined) {
      await click(keepAnswering);
    }
    expect(document.querySelector(".wqf-confirm")).toBeNull();
    expect(container.querySelector(".wqf-results")).toBeNull();

    const again = buttonByText("Finish quiz");
    if (again !== undefined) {
      await click(again);
    }
    const anyway = buttonByText("Finish anyway");
    if (anyway !== undefined) {
      await click(anyway);
    }
    expect(container.querySelector(".wqf-results")).not.toBeNull();
    expect(document.activeElement?.id).toBe("wqf-results-title");
  });

  it("checks an untouched ordering question in its shown order", async () => {
    await mount(<QuizApp quiz={quiz} />);
    const second = container.querySelectorAll<HTMLButtonElement>(".wqf-navigator__item")[1];
    if (second !== undefined) {
      await click(second);
    }
    const check = buttonByText("Check answer");
    expect(check?.disabled).toBe(false);
    if (check !== undefined) {
      await click(check);
    }
    expect(container.querySelector(".wqf-feedback")).not.toBeNull();
    // Graded items drop their editing controls but keep a text status.
    expect(container.querySelector(".wqf-ordering__controls")).toBeNull();
    expect(container.querySelector(".wqf-ordering__item .wqf-status-label")).not.toBeNull();
  });

  it("labels missed multi-select answers instead of relying on color", () => {
    const multi: CompiledQuiz["questions"][number] = {
      id: "m1",
      type: "multi-select",
      prompt: "<p>Pick</p>",
      points: 2,
      tags: [],
      options: [
        { id: "a", text: "<p>A</p>" },
        { id: "b", text: "<p>B</p>" },
        { id: "c", text: "<p>C</p>" },
      ],
      correctOptionIds: ["a", "b"],
      scoring: "partial",
    } as CompiledQuiz["questions"][number];
    render(
      <QuestionView
        question={multi}
        answer={{ type: "multi-select", selectedOptionIds: ["a", "c"] }}
        onChange={() => {}}
        result={{
          questionId: "m1",
          type: "multi-select",
          status: "partial",
          points: 0.6667,
          maxPoints: 2,
        }}
        disabled
        showCorrectAnswer
        seed="s"
      />,
      container,
    );
    const statuses = [...container.querySelectorAll(".wqf-option")].map((option) =>
      option.getAttribute("data-wqf-status"),
    );
    expect(statuses).toEqual(["correct", "missed", "incorrect"]);
    expect(container.textContent).toContain("Missed");
    expect(container.querySelector(".wqf-question--locked")).not.toBeNull();
  });
});

describe("ResultsView history", () => {
  it("does not double-count an attempt when the view remounts", async () => {
    const contentHash = computeContentHash(quiz);
    let session = createSession(quiz, { contentHash, seed: "history" });
    session = setAnswer(session, "q1", { type: "single-choice", selectedOptionId: "a" });
    const completed = completeSession(session, quiz, {
      completedAt: "2026-12-09T10:00:00.000Z",
    }).state;

    await mount(<ResultsView quiz={quiz} session={completed} onRetry={() => {}} />);
    expect(loadAttemptHistory("interaction-quiz")).toHaveLength(1);

    await act(async () => {
      render(null, container);
    });
    await mount(<ResultsView quiz={quiz} session={completed} onRetry={() => {}} />);
    expect(loadAttemptHistory("interaction-quiz")).toHaveLength(1);
  });
});
