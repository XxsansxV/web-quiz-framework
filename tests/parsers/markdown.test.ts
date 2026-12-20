import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseQuizJson } from "../../src/parsers/json";
import { parseQuizMarkdown } from "../../src/parsers/markdown";
import { serializeQuizToJson, serializeQuizToMarkdown } from "../../src/parsers/serializer";

const sampleMarkdown = readFileSync(
  new URL("../fixtures/sample-all-types.md", import.meta.url),
  "utf8",
);
const allTypesJson = readFileSync(
  new URL("../fixtures/valid-all-types.json", import.meta.url),
  "utf8",
);

function parseMarkdownOrThrow(source: string) {
  const result = parseQuizMarkdown(source);
  if (!result.ok) {
    throw new Error(`Expected a valid quiz, got: ${JSON.stringify(result.diagnostics, null, 2)}`);
  }
  return result.quiz;
}

function parseJsonOrThrow(source: string) {
  const result = parseQuizJson(source);
  if (!result.ok) {
    throw new Error(`Expected a valid quiz, got: ${JSON.stringify(result.diagnostics, null, 2)}`);
  }
  return result.quiz;
}

describe("parseQuizMarkdown", () => {
  it("parses the documented all-question-types example", () => {
    const quiz = parseMarkdownOrThrow(sampleMarkdown);
    expect(quiz.id).toBe("web-fundamentals-demo");
    expect(quiz.intro).toContain("Welcome!");
    expect(quiz.questions.map((question) => question.type)).toEqual([
      "single-choice",
      "multi-select",
      "true-false",
      "short-answer",
      "long-answer",
      "ordering",
      "matching",
    ]);

    const [q1, q2, q3, q4, q5, q6, q7] = quiz.questions;
    expect(q1).toMatchObject({
      id: "q1",
      title: "HTTP Created Status",
      points: 1,
      correctOptionId: "opt-2",
    });
    expect(q1?.type === "single-choice" && q1.options).toHaveLength(5);
    expect(q2).toMatchObject({ scoring: "partial", correctOptionIds: ["opt-1", "opt-3", "opt-4"] });
    expect(q3).toMatchObject({
      correctAnswer: false,
      labels: { true: "True", false: "False" },
      hint: "Think about how `unknown` differs from `any`.",
    });
    expect(q4).toMatchObject({ acceptedAnswers: ["Content-Type", "content type"] });
    expect(q5).toMatchObject({ points: 4, gradingMode: "self-assessment", minWords: 15 });
    expect(q5?.type === "long-answer" && q5.rubric).toHaveLength(2);
    expect(q6?.type === "ordering" && q6.items.map((item) => item.id)).toEqual([
      "item-1",
      "item-2",
      "item-3",
      "item-4",
    ]);
    expect(q7?.type === "matching" && q7.pairs).toHaveLength(3);
    expect(q7?.type === "matching" && q7.distractors).toEqual(["Starts a hosted SQL database"]);
  });

  it("parses an empty document into schema errors instead of throwing", () => {
    const result = parseQuizMarkdown("");
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics.length).toBeGreaterThan(0);
  });

  it("reports malformed YAML frontmatter with a line", () => {
    const result = parseQuizMarkdown(
      "---\ntitle: [unclosed\n---\n\n## Q {#q1 type=true-false}\nBody",
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics[0]?.code).toBe("E_INVALID_FRONTMATTER");
    expect(result.diagnostics[0]?.line).toBeGreaterThanOrEqual(1);
  });

  it("reports a missing question id at the heading", () => {
    const result = parseQuizMarkdown("## No id {type=true-false}\n\nBody");
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    const diagnostic = result.diagnostics.find((entry) => entry.code === "E_MISSING_QUESTION_ID");
    expect(diagnostic).toMatchObject({ line: 1, column: 1 });
  });

  it("reports an unknown question type", () => {
    const result = parseQuizMarkdown("## Q {#q1 type=essay}\n\nBody");
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics.some((entry) => entry.code === "E_UNKNOWN_QUESTION_TYPE")).toBe(true);
  });

  it("reports an unknown directive at its own position", () => {
    const result = parseQuizMarkdown("## Q {#q1 type=true-false}\n\nBody\n\n:::nonsense\n- x\n:::");
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    const diagnostic = result.diagnostics.find((entry) => entry.code === "E_UNKNOWN_DIRECTIVE");
    expect(diagnostic).toMatchObject({ line: 5, column: 1 });
  });

  it("does not crash on a colon directive in the intro or with colons in text", () => {
    const source = [
      "---",
      'schemaVersion: "1.0"',
      "id: colon-quiz",
      "title: Colon Quiz",
      "description: Sometimes the smallest characters make the biggest crashes.",
      "---",
      "",
      ":::note",
      "Remember: this counts.",
      ":::",
      "",
      "## Q1 {#q1 type=true-false answer=true}",
      "",
      "Is the sky: blue?",
    ].join("\n");
    const result = parseQuizMarkdown(source);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.quiz.intro).toContain(":::note");
      expect(result.quiz.intro).toContain("Remember: this counts.");
    }
  });

  it("reports an unexpected directive for the question type", () => {
    const result = parseQuizMarkdown(
      "## Q {#q1 type=true-false}\n\nBody\n\n:::order\n1. A\n2. B\n:::",
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics.some((entry) => entry.code === "E_UNEXPECTED_DIRECTIVE")).toBe(true);
  });

  it("reports a single-choice block without a correct option", () => {
    const result = parseQuizMarkdown(
      "## Q {#q1 type=single-choice}\n\nBody\n\n:::options\n- [ ] A\n- [ ] B\n:::",
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics.some((entry) => entry.code === "E_MISSING_CORRECT_OPTION")).toBe(
      true,
    );
  });

  it("reports an invalid rubric item", () => {
    const result = parseQuizMarkdown(
      "## Q {#q1 type=long-answer points=2}\n\nBody\n\n:::sample-answer\nAnswer\n:::\n\n:::rubric\n- no weight here\n:::",
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics.some((entry) => entry.code === "E_INVALID_RUBRIC_ITEM")).toBe(true);
  });

  it("maps schema errors on a question to that question's heading", () => {
    const source = [
      "---",
      'schemaVersion: "1.0"',
      "id: dup-quiz",
      "title: Dup Quiz",
      "---",
      "",
      "## One {#q1 type=true-false answer=true}",
      "",
      "Body",
      "",
      "## Two {#q1 type=true-false answer=true}",
      "",
      "Body",
    ].join("\n");
    const result = parseQuizMarkdown(source);
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    const diagnostic = result.diagnostics.find((entry) => entry.code === "E_DUPLICATE_QUESTION_ID");
    expect(diagnostic).toMatchObject({ line: 11, column: 1 });
  });
});

describe("unclosed directives and diagnostic locations", () => {
  const header = ["---", 'schemaVersion: "1.0"', "id: unclosed", "title: Unclosed", "---", ""];
  const question = (id: string, options: string[], close: boolean): string[] => [
    `## ${id.toUpperCase()} {#${id} type=single-choice}`,
    "",
    `Prompt ${id}.`,
    "",
    ":::options",
    ...options,
    ...(close ? [":::"] : []),
    "",
  ];

  it("reports an unclosed directive that swallows the next question", () => {
    const source = [
      ...header,
      ...question("q1", ["- [x] A", "- [ ] B"], false),
      ...question("q2", ["- [x] C", "- [ ] D"], true),
    ].join("\n");
    const result = parseQuizMarkdown(source, { file: "quiz.md" });
    expect(result.ok).toBe(false);
    const unclosed = result.diagnostics.filter((entry) => entry.code === "E_UNCLOSED_DIRECTIVE");
    expect(unclosed).toHaveLength(1);
    expect(unclosed[0]).toMatchObject({ file: "quiz.md", line: 11, column: 1 });
    expect(unclosed[0]?.message).toContain("line 15");
    expect(result.diagnostics.some((entry) => entry.code === "W_UNCLOSED_DIRECTIVE")).toBe(false);
  });

  it("warns about an unclosed directive at the end of the file but still parses it", () => {
    const source = [...header, ...question("q1", ["- [x] A", "- [ ] B"], false)].join("\n");
    const result = parseQuizMarkdown(source, { file: "quiz.md" });
    expect(result.ok).toBe(true);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({ code: "W_UNCLOSED_DIRECTIVE", file: "quiz.md", line: 11 }),
    ]);
    if (result.ok) {
      expect(result.quiz.questions).toHaveLength(1);
    }
  });

  it("gives parser diagnostics the file as well as the line and column", () => {
    const source = [...header, "## Bad {#q1 type=bogus}", "", "Prompt."].join("\n");
    const result = parseQuizMarkdown(source, { file: "quiz.md" });
    expect(
      result.diagnostics.find((entry) => entry.code === "E_UNKNOWN_QUESTION_TYPE"),
    ).toMatchObject({ file: "quiz.md", line: 7, column: 1 });
  });
});

describe("Markdown <-> JSON parity", () => {
  it("parses equivalent .md and .json representations to deeply equal documents", () => {
    const markdownQuiz = parseMarkdownOrThrow(sampleMarkdown);
    const jsonQuiz = parseJsonOrThrow(serializeQuizToJson(markdownQuiz));
    expect(jsonQuiz).toEqual(markdownQuiz);
  });

  it("round-trips .md -> canonical doc -> .md without losing information", () => {
    const first = parseMarkdownOrThrow(sampleMarkdown);
    const second = parseMarkdownOrThrow(serializeQuizToMarkdown(first));
    expect(second).toEqual(first);
  });

  it("round-trips the all-types JSON fixture through Markdown", () => {
    const jsonQuiz = {
      ...parseJsonOrThrow(allTypesJson),
      cover: { src: "./assets/cover.png", alt: "Catalog illustration" },
    };
    const markdownQuiz = parseMarkdownOrThrow(serializeQuizToMarkdown(jsonQuiz));
    expect(markdownQuiz).toEqual(jsonQuiz);
  });

  it("round-trips a per-quiz customCss path through frontmatter", () => {
    const jsonQuiz = { ...parseJsonOrThrow(allTypesJson), customCss: "./styles/alpha.css" };
    const markdownQuiz = parseMarkdownOrThrow(serializeQuizToMarkdown(jsonQuiz));
    expect(markdownQuiz).toEqual(jsonQuiz);
  });

  it("round-trips a per-quiz socialImage path through frontmatter", () => {
    const jsonQuiz = { ...parseJsonOrThrow(allTypesJson), socialImage: "./assets/card.png" };
    const written = serializeQuizToMarkdown(jsonQuiz);
    expect(written).toContain("\nsocialImage: ./assets/card.png\n");
    expect(parseMarkdownOrThrow(written)).toEqual(jsonQuiz);
  });

  it("reads filters from frontmatter like JSON, and writes one value as a scalar", () => {
    const markdown = sampleMarkdown.replace(
      /^---\n/,
      "---\nfilters:\n  grade: 7\n  subject: [Math, Physics]\n",
    );
    const markdownQuiz = parseMarkdownOrThrow(markdown);
    expect(markdownQuiz.filters).toEqual({ grade: ["7"], subject: ["Math", "Physics"] });
    expect(parseJsonOrThrow(serializeQuizToJson(markdownQuiz))).toEqual(markdownQuiz);
    const written = serializeQuizToMarkdown(markdownQuiz);
    expect(written).toContain('  grade: "7"\n');
    expect(parseMarkdownOrThrow(written)).toEqual(markdownQuiz);
  });

  it("round-trips the quiz lang through frontmatter", () => {
    const jsonQuiz = { ...parseJsonOrThrow(allTypesJson), lang: "ar" };
    const written = serializeQuizToMarkdown(jsonQuiz);
    expect(written).toContain("\nlang: ar\n");
    expect(parseMarkdownOrThrow(written)).toEqual(jsonQuiz);
  });

  it("round-trips pool membership through heading attributes", () => {
    const quiz = parseMarkdownOrThrow(sampleMarkdown);
    const pooled = {
      ...quiz,
      questions: quiz.questions.map((question, index) =>
        index === 0 ? { ...question, pool: "security" } : question,
      ),
    };
    const reparsed = parseMarkdownOrThrow(serializeQuizToMarkdown(pooled));
    expect(reparsed.questions[0]?.pool).toBe("security");
    expect(reparsed).toEqual(pooled);
  });

  it("round-trips terminal-output and cloze questions", () => {
    const source = [
      "---",
      'schemaVersion: "1.0"',
      "id: new-types",
      "title: New Types",
      "---",
      "",
      '## Terminal {#q1 type=terminal-output command="echo hi" points=1}',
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
      "The port is {{port}} and the protocol is {{proto}}.",
      "",
      ":::blanks",
      "- {#port} 443",
      "- {#proto} https, HTTP",
      ":::",
    ].join("\n");
    const quiz = parseMarkdownOrThrow(source);
    expect(quiz.questions[0]).toMatchObject({
      type: "terminal-output",
      command: "echo hi",
      correctOptionId: "opt-1",
    });
    expect(quiz.questions[1]).toMatchObject({
      type: "cloze",
      blanks: [
        { id: "port", acceptedAnswers: ["443"] },
        { id: "proto", acceptedAnswers: ["https", "HTTP"] },
      ],
    });
    expect(parseMarkdownOrThrow(serializeQuizToMarkdown(quiz))).toEqual(quiz);
  });

  it("round-trips regex-based short answers (including slashes)", () => {
    const source = [
      "---",
      'schemaVersion: "1.0"',
      "id: regex-quiz",
      "title: Regex Quiz",
      "---",
      "",
      "## Q {#q1 type=short-answer}",
      "",
      "Body",
      "",
      ":::answers",
      "- accepted",
      "",
      ":::regex",
      "^https?://example\\.com/\\d+$",
      ":::",
      ":::",
    ].join("\n");
    const first = parseMarkdownOrThrow(source);
    expect(first.questions[0]).toMatchObject({
      regexPattern: "^https?://example\\.com/\\d+$",
    });
    const second = parseMarkdownOrThrow(serializeQuizToMarkdown(first));
    expect(second).toEqual(first);
  });

  it("round-trips placeholders and per-blank cloze settings", () => {
    const jsonQuiz = parseJsonOrThrow(
      JSON.stringify({
        schemaVersion: "1.0",
        id: "placeholder-quiz",
        title: "Placeholder Quiz",
        questions: [
          {
            id: "short",
            type: "short-answer",
            prompt: "Header?",
            acceptedAnswers: ["Content-Type"],
            placeholder: "e.g. Content-Type",
          },
          {
            id: "long",
            type: "long-answer",
            prompt: "Explain.",
            gradingMode: "keyword",
            keywords: [{ term: "cache" }],
            placeholder: "Write (at least) a paragraph",
          },
          {
            id: "fill",
            type: "cloze",
            prompt: "{{port}} {{fn}} {{scheme}}",
            blanks: [
              {
                id: "port",
                acceptedAnswers: ["443"],
                caseSensitive: true,
                placeholder: "port (number)",
              },
              { id: "fn", acceptedAnswers: ["f(x)"] },
              { id: "scheme", acceptedAnswers: ["HTTPS"], placeholder: "scheme" },
            ],
          },
        ],
      }),
    );
    expect(parseMarkdownOrThrow(serializeQuizToMarkdown(jsonQuiz))).toEqual(jsonQuiz);
  });

  it("keeps an answer that merely ends in parentheses as an accepted answer", () => {
    const source = [
      "---",
      'schemaVersion: "1.0"',
      "id: paren-quiz",
      "title: Paren Quiz",
      "---",
      "",
      "## {#q1 type=cloze}",
      "",
      "Call {{call}}.",
      "",
      ":::blanks",
      "- {#call} f(x), g(y) (caseSensitive=true)",
      ":::",
    ].join("\n");
    expect(parseMarkdownOrThrow(source).questions[0]).toMatchObject({
      blanks: [{ id: "call", acceptedAnswers: ["f(x)", "g(y)"], caseSensitive: true }],
    });
  });

  it("writes ordering items in correctOrder so converting keeps the answer key", () => {
    const jsonQuiz = parseJsonOrThrow(
      JSON.stringify({
        schemaVersion: "1.0",
        id: "order-quiz",
        title: "Order Quiz",
        questions: [
          {
            id: "q1",
            type: "ordering",
            prompt: "Order these.",
            items: [
              { id: "b", text: "B" },
              { id: "a", text: "A" },
              { id: "c", text: "C" },
            ],
            correctOrder: ["a", "b", "c"],
          },
        ],
      }),
    );
    const question = parseMarkdownOrThrow(serializeQuizToMarkdown(jsonQuiz)).questions[0];
    expect(question).toMatchObject({ type: "ordering" });
    expect(question?.type === "ordering" && question.items.map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(question?.type === "ordering" && question.correctOrder).toBeUndefined();
  });

  it("round-trips answers containing separators and Markdown punctuation", () => {
    const jsonQuiz = parseJsonOrThrow(
      JSON.stringify({
        schemaVersion: "1.0",
        id: "separators",
        title: "Separators",
        questions: [
          {
            id: "short",
            type: "short-answer",
            prompt: "Path?",
            acceptedAnswers: ["/usr/bin/", "[x]", "2*3*4", "a, b", "C:\\path\\,x"],
          },
          {
            id: "fill",
            type: "cloze",
            prompt: "{{n}}",
            blanks: [{ id: "n", acceptedAnswers: ["1,000", "1 000", "f(x)"] }],
          },
          {
            id: "pairs",
            type: "matching",
            prompt: "Match.",
            pairs: [
              { id: "p1", left: "`std::vector`", right: "C++ :: container" },
              { id: "p2", left: "list", right: "Python" },
            ],
          },
          {
            id: "words",
            type: "long-answer",
            prompt: "Explain.",
            gradingMode: "keyword",
            keywords: [{ term: "f(x)" }, { term: "cache", weight: 2, caseSensitive: true }],
          },
        ],
      }),
    );
    expect(parseMarkdownOrThrow(serializeQuizToMarkdown(jsonQuiz))).toEqual(jsonQuiz);
  });

  it("rejects regex flags that would be silently ignored", () => {
    const quizWith = (heading: string, regex: string) =>
      [
        "---",
        'schemaVersion: "1.0"',
        "id: flags",
        "title: Flags",
        "---",
        "",
        heading,
        "",
        "P",
        "",
        ":::answers",
        `- ${regex}`,
        ":::",
      ].join("\n");
    const codes = (source: string) => {
      const result = parseQuizMarkdown(source);
      return result.ok ? [] : result.diagnostics.map((diagnostic) => diagnostic.code);
    };
    expect(codes(quizWith("## {#q1 type=short-answer}", "/^ab$/m"))).toContain(
      "E_UNSUPPORTED_REGEX_FLAGS",
    );
    expect(codes(quizWith("## {#q1 type=short-answer caseSensitive=true}", "/^ab$/i"))).toContain(
      "E_UNSUPPORTED_REGEX_FLAGS",
    );
    expect(codes(quizWith("## {#q1 type=short-answer}", "/^ab$/i"))).toEqual([]);
  });

  it("warns about unanchored regular expressions", () => {
    const result = parseQuizJson(
      JSON.stringify({
        schemaVersion: "1.0",
        id: "anchors",
        title: "Anchors",
        questions: [
          { id: "loose", type: "short-answer", prompt: "Port?", regexPattern: "443" },
          { id: "tight", type: "short-answer", prompt: "Port?", regexPattern: "^443$" },
        ],
      }),
    );
    expect(result.ok).toBe(true);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        severity: "warning",
        code: "W_UNANCHORED_REGEX",
        path: "questions[0].regexPattern",
      }),
    ]);
  });
});
