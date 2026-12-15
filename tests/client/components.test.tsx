import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render } from "preact-render-to-string";
import { beforeAll, describe, expect, it } from "vitest";
import { CatalogApp } from "../../src/client/components/CatalogApp";
import { QuizApp } from "../../src/client/components/QuizApp";
import { QuizPlayer } from "../../src/client/components/QuizPlayer";
import { ResultsView } from "../../src/client/components/ResultsView";
import { SharedResultView } from "../../src/client/components/SharedResultView";
import { QuestionView } from "../../src/client/components/questions";
import type { SharedResult } from "../../src/client/share";
import { compileQuiz } from "../../src/content";
import { completeSession, createSession, setAnswer } from "../../src/engine";
import { parseQuizJson } from "../../src/parsers/json";
import { parseQuizMarkdown } from "../../src/parsers/markdown";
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
  it("shuffles choice options only when given an optionSeed", () => {
    const optionOrder = (optionSeed?: string): string[] =>
      [
        ...render(
          <QuestionView
            question={questionAt(0)}
            answer={undefined}
            onChange={() => {}}
            showCorrectAnswer={false}
            seed="test-seed"
            optionSeed={optionSeed}
          />,
        ).matchAll(/value="([^"]+)"/g),
      ].map((match) => match[1] ?? "");
    expect(optionOrder()).toEqual(["a", "b", "c", "d", "e"]);
    const shuffled = optionOrder("attempt-1:q1:options");
    expect(shuffled).not.toEqual(["a", "b", "c", "d", "e"]);
    expect([...shuffled].sort()).toEqual(["a", "b", "c", "d", "e"]);
    expect(optionOrder("attempt-1:q1:options")).toEqual(shuffled);
  });

  it("renders single-choice as a radio group", () => {
    const html = renderQuestion(0);
    expect(html).toContain("<fieldset");
    // The prompt is a block that names the group (a legend would let rich
    // prompts overflow the card).
    expect(html).not.toContain("<legend");
    expect(html).toContain('aria-labelledby="wqf-q1-prompt"');
    expect(html).toContain('id="wqf-q1-prompt"');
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
    // Deferred mode (no per-question check) keeps the sample answer hidden.
    expect(html).not.toContain("Reveal sample answer");
    const immediate = render(
      <QuestionView
        question={questionAt(4)}
        answer={undefined}
        onChange={() => {}}
        onCheck={() => {}}
        showCorrectAnswer={false}
        seed="test-seed"
      />,
    );
    expect(immediate).toContain("Reveal sample answer");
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

  it("renders terminal-output and cloze questions", async () => {
    const source = [
      "---",
      'schemaVersion: "1.0"',
      "id: new-types",
      "title: New Types",
      "---",
      "",
      '## Terminal {#q1 type=terminal-output command="echo hi"}',
      "",
      "What does this print?",
      "",
      ":::options",
      "- [x] hi",
      "- [ ] bye",
      ":::",
      "",
      "## Cloze {#q2 type=cloze points=2}",
      "",
      "Port {{port}} and protocol {{proto}}.",
      "",
      ":::blanks",
      "- {#port} 443",
      "- {#proto} https",
      ":::",
    ].join("\n");
    const parsed = parseQuizMarkdown(source);
    if (!parsed.ok) {
      throw new Error(JSON.stringify(parsed.diagnostics));
    }
    const compiled = await compileQuiz(parsed.quiz, { sourceDir: "tests/fixtures" });
    const terminal = compiled.quiz.questions[0];
    const clozeQuestion = compiled.quiz.questions[1];
    if (terminal?.type !== "terminal-output" || clozeQuestion?.type !== "cloze") {
      throw new Error("unexpected compiled types");
    }

    const terminalHtml = render(
      <QuestionView
        question={terminal}
        answer={undefined}
        onChange={() => {}}
        showCorrectAnswer={false}
        seed="s"
      />,
    );
    expect(terminalHtml).toContain("wqf-terminal");
    expect(terminalHtml).toContain("echo hi");

    const clozeHtml = render(
      <QuestionView
        question={clozeQuestion}
        answer={undefined}
        onChange={() => {}}
        showCorrectAnswer={false}
        seed="s"
      />,
    );
    expect(clozeHtml.match(/wqf-cloze__input/g)).toHaveLength(2);
    expect(clozeHtml).toContain("Fill in the blanks");
    expect(clozeHtml).toContain('aria-label="Blank 1: port"');
    expect(clozeHtml).toContain('aria-label="Blank 2: proto"');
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
              source: { format: "json", text: '{"schemaVersion":"1.0"}' },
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
    expect(html).toContain("View source (JSON)");
    // The source opens in a dialog instead of growing the card.
    expect(html).not.toContain("{&quot;schemaVersion&quot;:&quot;1.0&quot;}");
    expect(html).toContain('<main id="wqf-main"');
  });
});

describe("QuizApp", () => {
  it("renders the intro page with start, exit, and settings controls", () => {
    const html = render(<QuizApp quiz={quiz} />);
    expect(html).toContain("Start quiz");
    expect(html).toContain("7 questions");
    expect(html).toContain('aria-label="Exit quiz"');
    expect(html).toContain('aria-label="Settings"');
  });

  it("renders the runner with navigator once the intro is skipped", () => {
    const html = render(<QuizApp quiz={{ ...quiz, intro: undefined }} />);
    expect(html).toContain("Question 1: <span>HTTP Created Status</span>");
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

describe("SharedResultView", () => {
  it("renders a decoded shared result", () => {
    const result: SharedResult = {
      v: 1,
      quiz: quiz.slug,
      title: quiz.title,
      score: 1,
      maxScore: 2,
      percentage: 50,
      passed: false,
      results: [{ id: "q1", status: "incorrect", points: 0, max: 1 }],
    };
    const html = render(<SharedResultView quiz={quiz} result={result} />);
    expect(html).toContain("Shared result");
    expect(html).toContain("Take this quiz");
    expect(html).toContain("Incorrect");
  });
});

describe("QuizPlayer", () => {
  it("renders a compact one-question-at-a-time player", () => {
    const html = render(<QuizPlayer quiz={quiz} persist={false} />);
    expect(html).toContain("Question 1");
    expect(html).toContain("Check answer");
    expect(html).toContain("Next question");
    expect(html).not.toContain("Question navigator");
  });
});
