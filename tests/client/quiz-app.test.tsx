// @vitest-environment happy-dom
import type { JSX } from "preact";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

  it("answers, checks, and moves on with one key each", async () => {
    await mount(<QuizApp quiz={quiz} />);
    const press = async (init: KeyboardEventInit, target?: Element | null): Promise<void> => {
      await act(async () => {
        (target ?? document.activeElement ?? document.body).dispatchEvent(
          new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }),
        );
      });
    };
    container.querySelector<HTMLInputElement>("#wqf-q1-a")?.focus();

    // A digit chooses that option and moves focus to it.
    await press({ key: "2" });
    const second = container.querySelector<HTMLInputElement>("#wqf-q1-b");
    expect(second?.checked).toBe(true);
    expect(document.activeElement).toBe(second);

    // Ctrl/Cmd + Enter checks first (an answer is given) ...
    await press({ key: "Enter", ctrlKey: true });
    expect(container.querySelector(".wqf-feedback")).not.toBeNull();
    expect(container.textContent).toContain("Question 1");
    // ... then goes to the next question.
    await press({ key: "Enter", metaKey: true });
    expect(container.textContent).toContain("Question 2");

    // From outside the card (focus on the page), the shortcuts still work.
    (document.activeElement as HTMLElement | null)?.blur();
    await press({ key: "Enter", shiftKey: true }, document.body);
    expect(container.textContent).toContain("Question 1");
  });

  it("leaves digits to text boxes and skips unanswered questions", async () => {
    await mount(<QuizApp quiz={quiz} />);
    await act(async () => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }),
      );
    });
    // Unanswered: Ctrl + Enter skips to question 2. An untouched ordering
    // question can be checked as shown, so there it checks, then moves on.
    for (let step = 0; step < 2; step += 1) {
      await act(async () => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }),
        );
      });
    }
    expect(container.textContent).toContain("Question 3");
    const input = container.querySelector<HTMLInputElement>(".wqf-text-input");
    input?.focus();
    // A digit typed into a text box is text, not an option choice.
    const digit = new KeyboardEvent("keydown", { key: "1", bubbles: true, cancelable: true });
    input?.dispatchEvent(digit);
    expect(digit.defaultPrevented).toBe(false);
    // Single-line text box: Shift + Enter still goes back.
    await act(async () => {
      input?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true }),
      );
    });
    expect(container.textContent).toContain("Question 2");
  });

  it("opens the keyboard shortcuts with ? and from Settings", async () => {
    await mount(<QuizApp quiz={quiz} />);
    await act(async () => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "?", bubbles: true }));
    });
    const dialog = container.querySelector('dialog[aria-labelledby="wqf-shortcuts-title"]');
    expect(dialog?.textContent).toContain("Keyboard shortcuts");
    expect(dialog?.textContent).toContain("Main action");
    const close = dialog?.querySelector<HTMLButtonElement>(
      'button[aria-label="Close keyboard shortcuts"]',
    );
    if (close != null) {
      await click(close);
    }
    expect(container.querySelector('dialog[aria-labelledby="wqf-shortcuts-title"]')).toBeNull();

    const settings = container.querySelector<HTMLButtonElement>('button[aria-label="Settings"]');
    if (settings !== null) {
      await click(settings);
    }
    const open = buttonByText("Keyboard shortcuts");
    expect(open).toBeDefined();
    if (open !== undefined) {
      await click(open);
    }
    expect(container.querySelector('dialog[aria-labelledby="wqf-shortcuts-title"]')).not.toBeNull();
  });

  it("reviews a flashcard and persists the schedule", async () => {
    await mount(<FlashcardApp quiz={quiz} onExit={() => {}} />);
    const showAnswer = buttonByText("Show answer");
    expect(showAnswer).toBeDefined();
    if (showAnswer !== undefined) {
      await click(showAnswer);
    }
    const good = [...container.querySelectorAll("button")].find((button) =>
      /^Good.*next review in/.test(button.textContent ?? ""),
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
  beforeEach(() => {
    vi.stubGlobal("matchMedia", undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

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

describe("password dialog", () => {
  const lockedQuiz: CompiledQuiz = {
    ...quiz,
    settings: QuizSettingsSchema.parse({
      password: {
        secret: "secret-elementary-school-student",
        message: "Class only",
      },
    }),
  };

  it("shows the password gate before starting a password-protected quiz", async () => {
    await mount(<QuizApp quiz={lockedQuiz} />);

    const start = buttonByText("Start quiz");
    if (start === undefined) throw new Error("couldn't find the Start quiz button");
    await click(start);

    const dialog = container.querySelector<HTMLDialogElement>("dialog[open]");
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("This quiz is locked");

    // The gate must be a gate while the quiz should still be on the intro
    expect(buttonByText("Start quiz")).toBeDefined();
    expect(container.textContent).not.toContain("Question 1");
  });

  it("does not show the password gate for an unlocked quiz with an intro", async () => {
    const unlockedQuiz: CompiledQuiz = {
      ...quiz,
      intro: "<p>Welcome</p>",
    };
    await mount(<QuizApp quiz={unlockedQuiz} />);

    const start = buttonByText("Start quiz");
    if (start === undefined) throw new Error("couldn't find the Start quiz button");
    await click(start);

    expect(container.querySelector("dialog[open]")).toBeNull();
    expect(container.textContent).toContain("Question 1");
  });

  it("keeps the gate open and shows an error for a wrong password", async () => {
    await mount(<QuizApp quiz={lockedQuiz} />);

    const start = buttonByText("Start quiz");
    if (start === undefined) throw new Error("could not find the Start quiz button");
    await click(start);

    const input = container.querySelector<HTMLInputElement>("#wqf-password-input");
    if (input === null) throw new Error("can't find password input");
    await act(async () => {
      input.value = "This ain't the password yuh";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await click(buttonByText("Unlock")!);

    expect(container.querySelector("dialog[open]")).not.toBeNull();

    await vi.waitFor(() => {
      expect(container.querySelector("dialog[open] [role='alert']")).not.toBeNull();
    });

    const alert = container.querySelector("dialog[open] [role='alert']");
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain("wrong");

    expect(buttonByText("Start quiz")).toBeDefined();
  });

  it("proceeds to the quiz when given the correct password", async () => {
    await mount(<QuizApp quiz={lockedQuiz} />);

    const start = buttonByText("Start quiz");
    if (start === undefined) throw new Error("Couldn't find the Start quiz button");
    await click(start);

    const input = container.querySelector<HTMLInputElement>("#wqf-password-input");
    if (input === null) throw new Error("Didn't find the password inputter");
    await act(async () => {
      input.value = "secret-elementary-school-student";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    await click(buttonByText("Unlock")!);

    expect(container.querySelector("dialog[open]")).toBeNull();

    expect(container.textContent).toContain("Question 1");
  });

  it("cancels the gate, restores focus to Start, and does not start.", async () => {
    await mount(<QuizApp quiz={lockedQuiz} />);

    const start = buttonByText("Start quiz");
    if (start === undefined) throw new Error("Didn't find the start button.");
    start.focus();
    await click(start);

    const cancel = buttonByText("Cancel");
    if (cancel === undefined) throw new Error("Didn't find the cancel button.");
    await click(cancel);

    expect(container.querySelector("dialog[open]")).toBeNull();
    expect(document.activeElement).toBe(start);
    expect(buttonByText("Start quiz")).toBeDefined();
  });
});

describe("integrity mode", () => {
  const leave = async (): Promise<void> => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists what is monitored, warns on leaving, and submits at the limit", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-13T10:00:00Z"));
    const integrityQuiz: CompiledQuiz = {
      ...quiz,
      settings: QuizSettingsSchema.parse({
        integrity: { focusLoss: "submit", maxFocusLoss: 2, blockCopy: true },
      }),
    };
    await mount(<QuizApp quiz={integrityQuiz} />);

    // The intro states the rules before starting, and holds back flashcards.
    expect(container.textContent).toContain("Integrity mode");
    expect(container.textContent).toContain("After you leave 2 times");
    expect(container.textContent).toContain("Copying question text is blocked");
    expect(buttonByText("Study with flashcards")).toBeUndefined();

    // Nothing is recorded before the quiz starts.
    await leave();
    expect(container.textContent).not.toContain("You left the quiz");

    await click(buttonByText("Start quiz")!);
    await leave();
    expect(container.textContent).toContain("You left the quiz");
    expect(container.textContent).toContain("If you leave 1 more time");
    await click(buttonByText("Return to the quiz")!);
    expect(container.textContent).not.toContain("You left the quiz");

    // Copying question text is blocked and recorded; a second leave submits.
    const copy = new Event("copy", { bubbles: true, cancelable: true });
    await act(async () => {
      container.querySelector(".wqf-question-card")?.dispatchEvent(copy);
    });
    expect(copy.defaultPrevented).toBe(true);
    vi.setSystemTime(new Date("2026-12-13T10:00:05Z"));
    await leave();
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.textContent).toContain("Integrity log");
    expect(container.textContent).toContain("Left the quiz: 2");
    expect(container.textContent).toContain("Copy attempts: 1");
  });
});
