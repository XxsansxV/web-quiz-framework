import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render } from "preact-render-to-string";
import { beforeAll, describe, expect, it } from "vitest";
import { CatalogApp } from "../../src/client/components/CatalogApp";
import { QuizApp } from "../../src/client/components/QuizApp";
import { ResultsView } from "../../src/client/components/ResultsView";
import { QuestionView } from "../../src/client/components/questions";
import { compileQuiz } from "../../src/content";
import { completeSession, createSession, setAnswer } from "../../src/engine";
import { parseQuizJson } from "../../src/parsers/json";
import type { CompiledQuestion, CompiledQuiz } from "../../src/schema";

let quiz: CompiledQuiz;

beforeAll(async () => {
  const source = readFileSync(new URL("../fixtures/valid-all-types.json", import.meta.url), "utf8");
  const parsed = parseQuizJson(source);
  if (!parsed.ok) {
    throw new Error(JSON.stringify(parsed.diagnostics));
  }
  const compiled = await compileQuiz(parsed.quiz, {
    sourceDir: fileURLToPath(new URL("../fixtures", import.meta.url)),
  });
  quiz = compiled.quiz;
});

function questionAt(index: number): CompiledQuestion {
  const question = quiz.questions[index];
  if (question === undefined) {
    throw new Error(`Missing question at index ${index}`);
  }
  return question;
}

function renderQuestion(index: number): string {
  return render(
    <QuestionView
      question={questionAt(index)}
      answer={undefined}
      onChange={() => {}}
      showCorrectAnswer={false}
      seed="test-seed"
    />,
  );
}

describe("question components", () => {
  it("renders single-choice as a radio group", () => {
    const html = renderQuestion(0);
    expect(html).toContain("<fieldset");
    expect(html).toContain("<legend");
    expect(html.match(/type="radio"/g)).toHaveLength(5);
    expect(html).toContain('name="wqf-q1"');
    expect(html).toContain('for="wqf-q1-a"');
  });

  it("renders multi-select as checkboxes with instructions", () => {
    const html = renderQuestion(1);
    expect(html.match(/type="checkbox"/g)).toHaveLength(4);
    expect(html).toContain("Select all that apply.");
    expect(html).toContain('aria-describedby="wqf-q2-instruction"');
  });

  it("renders true-false as two labelled radios", () => {
    const html = renderQuestion(2);
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html).toContain(">True<");
    expect(html).toContain(">False<");
  });

  it("renders short-answer as a labelled text input", () => {
    const html = renderQuestion(3);
    expect(html).toContain('type="text"');
    expect(html).toContain('id="wqf-q4-input"');
    expect(html).toContain('for="wqf-q4-input"');
  });

  it("renders long-answer with a live word counter", () => {
    const html = renderQuestion(4);
    expect(html).toContain("<textarea");
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("words");
    expect(html).toContain("Reveal sample answer");
  });

  it("renders ordering with keyboard move controls and a live region", () => {
    const html = renderQuestion(5);
    expect(html).toContain("Move ");
    expect(html).toContain(" up to position ");
    expect(html).toContain(" down to position ");
    expect(html).toContain("↑");
    expect(html).toContain("↓");
    expect(html).toContain('aria-live="polite"');
  });

  it("renders matching as two columns of cards", () => {
    const html = renderQuestion(6);
    expect(html.match(/wqf-matching__card--left/g)).toHaveLength(3);
    // 3 pair values + 1 distractor.
    expect(html.match(/wqf-matching__card--right/g)).toHaveLength(4);
    expect(html).toContain('aria-label="Items to match"');
    expect(html).toContain('aria-label="Available matches"');
    expect(html).toContain('data-wqf-nav="matching-left"');
  });
});

describe("CatalogApp", () => {
  it("renders search, filters, and quiz cards", () => {
    const html = render(
      <CatalogApp
        data={{
          title: "My Site",
          description: "Quizzes",
          quizzes: [
            {
              slug: "alpha",
              title: "Alpha",
              description: "First",
              category: "Demo",
              difficulty: "beginner",
              tags: ["x"],
              questionCount: 2,
            },
          ],
        }}
      />,
    );
    expect(html).toContain('type="search"');
    expect(html).toContain("Filters");
    expect(html).toContain("All categories");
    expect(html).toContain('href="quizzes/alpha/index.html"');
    expect(html).toContain("Not started");
    expect(html).toContain("Start quiz");
  });
});

describe("QuizApp", () => {
  it("renders the intro page with start, exit, and settings controls", () => {
    const html = render(<QuizApp quiz={quiz} />);
    expect(html).toContain("Start test");
    expect(html).toContain("7 questions");
    expect(html).toContain('aria-label="Exit quiz"');
    expect(html).toContain('aria-label="Settings"');
  });

  it("renders the runner with navigator once the intro is skipped", () => {
    const html = render(<QuizApp quiz={{ ...quiz, intro: undefined }} />);
    expect(html).toContain("Question 1: HTTP Created Status");
    expect(html).toContain("wqf-navigator");
    expect(html).toContain("Check answer");
  });
});

describe("ResultsView", () => {
  it("renders the score summary and review", () => {
    let session = createSession(quiz, { contentHash: "test-hash" });
    session = setAnswer(session, "q1", { type: "single-choice", selectedOptionId: "b" });
    const completed = completeSession(session, quiz).state;
    const html = render(<ResultsView quiz={quiz} session={completed} onRetry={() => {}} />);
    expect(html).toContain("Results");
    expect(html).toContain("Retry quiz");
    expect(html).toContain("Review");
    expect(html).toContain("Your answer");
    expect(html).toContain("Correct answer");
  });
});
