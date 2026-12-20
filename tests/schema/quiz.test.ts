import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { QuizDocumentSchema } from "../../src/schema/quiz";
import { validateQuiz } from "../../src/schema/validate";

const fixture = JSON.parse(
  readFileSync(new URL("../fixtures/valid-all-types.json", import.meta.url), "utf8"),
) as unknown;

function validSingleChoice(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "q1",
    type: "single-choice",
    prompt: "Pick one",
    options: [
      { id: "a", text: "A" },
      { id: "b", text: "B" },
    ],
    correctOptionId: "a",
    ...overrides,
  };
}

function makeQuiz(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: "1.0",
    id: "test-quiz",
    title: "Test Quiz",
    questions: [validSingleChoice()],
    ...overrides,
  };
}

function parseQuiz(overrides: Record<string, unknown> = {}) {
  return QuizDocumentSchema.safeParse(makeQuiz(overrides));
}

function parseQuestion(question: Record<string, unknown>) {
  return QuizDocumentSchema.safeParse(makeQuiz({ questions: [question] }));
}

/** Machine codes attached to issues (custom refinement codes when present). */
function issueCodes(result: ReturnType<typeof QuizDocumentSchema.safeParse>): string[] {
  if (result.success) {
    return [];
  }
  return result.error.issues.map((issue) => {
    const params =
      "params" in issue ? (issue.params as Record<string, unknown> | undefined) : undefined;
    const code = params?.["diagnosticCode"];
    return typeof code === "string" ? code : issue.code;
  });
}

describe("QuizDocumentSchema", () => {
  it("applies defaults for a minimal quiz", () => {
    const result = parseQuiz();
    expect(result.success).toBe(true);
    if (!result.success) {
      return;
    }
    expect(result.data.description).toBe("");
    expect(result.data.tags).toEqual([]);
    expect(result.data.settings).toEqual({
      defaultFeedbackMode: "immediate",
      allowFeedbackModeToggle: true,
      shuffleQuestions: false,
      shuffleOptions: false,
      passingScore: 70,
      showCorrectAnswer: true,
      allowRetry: true,
      layout: "paginated",
      theme: "default",
      pools: {},
    });
    expect(result.data.questions[0]?.points).toBe(1);
  });

  it("accepts the all-question-types fixture", () => {
    const result = QuizDocumentSchema.safeParse(fixture);
    expect(result.success).toBe(true);
    if (!result.success) {
      return;
    }
    expect(result.data.questions).toHaveLength(7);
    expect(result.data.questions.map((question) => question.type)).toEqual([
      "single-choice",
      "multi-select",
      "true-false",
      "short-answer",
      "long-answer",
      "ordering",
      "matching",
    ]);
  });

  it("rejects an unsupported schemaVersion", () => {
    expect(parseQuiz({ schemaVersion: "2.0" }).success).toBe(false);
  });

  it("rejects a non-kebab-case quiz id", () => {
    expect(parseQuiz({ id: "Test_Quiz" }).success).toBe(false);
  });

  it("rejects an empty title", () => {
    expect(parseQuiz({ title: "" }).success).toBe(false);
  });

  it("accepts a per-quiz socialImage path", () => {
    const result = parseQuiz({ socialImage: "./assets/card.png" });
    expect(result.success).toBe(true);
    if (!result.success) {
      return;
    }
    expect(result.data.socialImage).toBe("./assets/card.png");
  });

  it("rejects an empty or whitespace-only socialImage", () => {
    expect(parseQuiz({ socialImage: "" }).success).toBe(false);
    expect(parseQuiz({ socialImage: "   " }).success).toBe(false);
  });

  it("rejects an empty questions array", () => {
    expect(parseQuiz({ questions: [] }).success).toBe(false);
  });

  it("rejects unknown top-level keys", () => {
    const result = parseQuiz({ unknownKey: true });
    expect(result.success).toBe(false);
    expect(issueCodes(result)).toContain("unrecognized_keys");
  });

  it("rejects duplicate question ids", () => {
    const result = parseQuiz({
      questions: [validSingleChoice(), validSingleChoice({ prompt: "Again" })],
    });
    expect(issueCodes(result)).toContain("E_DUPLICATE_QUESTION_ID");
  });

  it("validates pool picks against pool size", () => {
    const questions = [
      validSingleChoice({ id: "p1", pool: "security" }),
      validSingleChoice({ id: "p2", pool: "security" }),
    ];
    expect(parseQuiz({ questions, settings: { pools: { security: 2 } } }).success).toBe(true);
    const result = parseQuiz({ questions, settings: { pools: { security: 3 } } });
    expect(issueCodes(result)).toContain("E_POOL_TOO_SMALL");
  });

  it("rejects picks for a pool no question belongs to", () => {
    const questions = [
      validSingleChoice({ id: "p1", pool: "security" }),
      validSingleChoice({ id: "p2", pool: "security" }),
    ];
    const typo = parseQuiz({ questions, settings: { pools: { Security: 1 } } });
    expect(issueCodes(typo)).toEqual(["E_POOL_UNKNOWN"]);
    expect(typo.success ? "" : typo.error.issues[0]?.message).toContain('"security"');
    const none = parseQuiz({
      questions: [validSingleChoice()],
      settings: { pools: { security: 1 } },
    });
    expect(issueCodes(none)).toEqual(["E_POOL_UNKNOWN"]);
  });
});

describe("single-choice question", () => {
  it.each([2, 3, 4, 5])("accepts %i options", (count) => {
    const options = Array.from({ length: count }, (_, index) => ({
      id: `o${index}`,
      text: `Option ${index}`,
    }));
    const result = parseQuestion(validSingleChoice({ options, correctOptionId: "o0" }));
    expect(result.success).toBe(true);
  });

  it("rejects fewer than 2 options", () => {
    const result = parseQuestion(
      validSingleChoice({ options: [{ id: "a", text: "A" }], correctOptionId: "a" }),
    );
    expect(result.success).toBe(false);
  });

  it("rejects duplicate option ids", () => {
    const result = parseQuestion(
      validSingleChoice({
        options: [
          { id: "a", text: "A" },
          { id: "a", text: "B" },
        ],
      }),
    );
    expect(issueCodes(result)).toContain("E_DUPLICATE_OPTION_ID");
  });

  it("rejects a correctOptionId that is not an option", () => {
    const result = parseQuestion(validSingleChoice({ correctOptionId: "missing" }));
    expect(issueCodes(result)).toContain("E_UNKNOWN_OPTION_ID");
  });
});

describe("multi-select question", () => {
  function validMultiSelect(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: "q2",
      type: "multi-select",
      prompt: "Pick some",
      options: [
        { id: "a", text: "A" },
        { id: "b", text: "B" },
        { id: "c", text: "C" },
      ],
      correctOptionIds: ["a", "c"],
      ...overrides,
    };
  }

  it.each([2, 3, 4, 5])("accepts %i options", (count) => {
    const options = Array.from({ length: count }, (_, index) => ({
      id: `o${index}`,
      text: `Option ${index}`,
    }));
    const result = parseQuestion(validMultiSelect({ options, correctOptionIds: ["o0"] }));
    expect(result.success).toBe(true);
  });

  it("rejects an empty correctOptionIds array", () => {
    expect(parseQuestion(validMultiSelect({ correctOptionIds: [] })).success).toBe(false);
  });

  it("rejects duplicate correct option ids", () => {
    const result = parseQuestion(validMultiSelect({ correctOptionIds: ["a", "a"] }));
    expect(issueCodes(result)).toContain("E_DUPLICATE_CORRECT_OPTION_ID");
  });

  it("rejects a correct option id that is not an option", () => {
    const result = parseQuestion(validMultiSelect({ correctOptionIds: ["missing"] }));
    expect(issueCodes(result)).toContain("E_UNKNOWN_OPTION_ID");
  });
});

describe("true-false question", () => {
  it("defaults the labels", () => {
    const result = parseQuestion({
      id: "q3",
      type: "true-false",
      prompt: "True or false?",
      correctAnswer: true,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.questions[0]?.type).toBe("true-false");
      expect(result.data.questions[0]).toMatchObject({
        labels: { true: "True", false: "False" },
      });
    }
  });

  it("rejects a missing correctAnswer", () => {
    expect(parseQuestion({ id: "q3", type: "true-false", prompt: "True or false?" }).success).toBe(
      false,
    );
  });
});

describe("short-answer question", () => {
  function validShortAnswer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: "q4",
      type: "short-answer",
      prompt: "Type it",
      acceptedAnswers: ["Content-Type"],
      ...overrides,
    };
  }

  it("rejects a question without accepted answers or a regex", () => {
    const result = parseQuestion(validShortAnswer({ acceptedAnswers: [] }));
    expect(issueCodes(result)).toContain("E_ANSWER_REQUIRED");
  });

  it("accepts a regex-only question", () => {
    expect(
      parseQuestion(validShortAnswer({ acceptedAnswers: [], regexPattern: "^foo\\d+$" })).success,
    ).toBe(true);
  });

  it("rejects an invalid regular expression", () => {
    const result = parseQuestion(validShortAnswer({ regexPattern: "(" }));
    expect(issueCodes(result)).toContain("E_INVALID_REGEX");
    expect(issueCodes(result)).not.toContain("E_UNSAFE_REGEX");
  });

  it("rejects a regular expression that can backtrack catastrophically", () => {
    const result = parseQuestion(validShortAnswer({ regexPattern: "^(a+)+$" }));
    expect(issueCodes(result)).toContain("E_UNSAFE_REGEX");
  });
});

describe("long-answer question", () => {
  function validLongAnswer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: "q5",
      type: "long-answer",
      prompt: "Explain",
      points: 4,
      sampleAnswer: "A model answer.",
      rubric: [
        { id: "r1", criterion: "First point", points: 2 },
        { id: "r2", criterion: "Second point", points: 2 },
      ],
      ...overrides,
    };
  }

  it("requires sampleAnswer in self-assessment mode", () => {
    const result = parseQuestion(validLongAnswer({ sampleAnswer: undefined }));
    expect(issueCodes(result)).toContain("E_SAMPLE_ANSWER_REQUIRED");
  });

  it("requires rubric points to match question points", () => {
    const result = parseQuestion(validLongAnswer({ points: 5 }));
    expect(issueCodes(result)).toContain("E_RUBRIC_TOTAL_MISMATCH");
  });

  it("rejects duplicate rubric ids", () => {
    const result = parseQuestion(
      validLongAnswer({
        rubric: [
          { id: "r1", criterion: "First", points: 2 },
          { id: "r1", criterion: "Second", points: 2 },
        ],
      }),
    );
    expect(issueCodes(result)).toContain("E_DUPLICATE_RUBRIC_ID");
  });

  it("requires keywords in keyword mode", () => {
    const result = parseQuestion(validLongAnswer({ gradingMode: "keyword", rubric: undefined }));
    expect(issueCodes(result)).toContain("E_KEYWORDS_REQUIRED");
  });

  it("accepts keyword mode with weighted keywords", () => {
    const result = parseQuestion(
      validLongAnswer({
        gradingMode: "keyword",
        rubric: undefined,
        sampleAnswer: undefined,
        keywords: [{ term: "caching", weight: 2 }],
      }),
    );
    expect(result.success).toBe(true);
  });

  it("rejects maxWords below minWords", () => {
    const result = parseQuestion(validLongAnswer({ minWords: 20, maxWords: 10 }));
    expect(issueCodes(result)).toContain("E_INVALID_WORD_BOUNDS");
  });
});

describe("ordering question", () => {
  function validOrdering(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: "q6",
      type: "ordering",
      prompt: "Order these",
      items: [
        { id: "first", text: "First" },
        { id: "second", text: "Second" },
      ],
      ...overrides,
    };
  }

  it("rejects fewer than 2 items", () => {
    expect(parseQuestion(validOrdering({ items: [{ id: "first", text: "First" }] })).success).toBe(
      false,
    );
  });

  it("rejects duplicate item ids", () => {
    const result = parseQuestion(
      validOrdering({
        items: [
          { id: "same", text: "A" },
          { id: "same", text: "B" },
        ],
      }),
    );
    expect(issueCodes(result)).toContain("E_DUPLICATE_ITEM_ID");
  });

  it("accepts a valid correctOrder permutation", () => {
    expect(parseQuestion(validOrdering({ correctOrder: ["second", "first"] })).success).toBe(true);
  });

  it("rejects a correctOrder that is not a permutation", () => {
    const result = parseQuestion(validOrdering({ correctOrder: ["first", "missing"] }));
    expect(issueCodes(result)).toContain("E_INVALID_CORRECT_ORDER");
  });
});

describe("terminal-output question", () => {
  function validTerminal(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: "q8",
      type: "terminal-output",
      prompt: "What does this print?",
      command: "echo hi",
      options: [
        { id: "a", text: "hi" },
        { id: "b", text: "bye" },
      ],
      correctOptionId: "a",
      ...overrides,
    };
  }

  it("accepts a valid question", () => {
    expect(parseQuestion(validTerminal()).success).toBe(true);
  });

  it("rejects an unknown correct option", () => {
    expect(issueCodes(parseQuestion(validTerminal({ correctOptionId: "z" })))).toContain(
      "E_UNKNOWN_OPTION_ID",
    );
  });

  it("rejects duplicate option ids", () => {
    const result = parseQuestion(
      validTerminal({
        options: [
          { id: "a", text: "hi" },
          { id: "a", text: "bye" },
        ],
      }),
    );
    expect(issueCodes(result)).toContain("E_DUPLICATE_OPTION_ID");
  });
});

describe("cloze question", () => {
  function validCloze(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: "q9",
      type: "cloze",
      prompt: "The port is {{port}}.",
      points: 2,
      blanks: [{ id: "port", acceptedAnswers: ["443"] }],
      ...overrides,
    };
  }

  it("accepts a valid question", () => {
    expect(parseQuestion(validCloze()).success).toBe(true);
  });

  it("rejects a blank that is not referenced in the prompt", () => {
    const result = parseQuestion(
      validCloze({
        blanks: [
          { id: "port", acceptedAnswers: ["443"] },
          { id: "unused", acceptedAnswers: ["x"] },
        ],
      }),
    );
    expect(issueCodes(result)).toContain("E_UNUSED_BLANK");
  });

  it("rejects a prompt marker without a blank definition", () => {
    const result = parseQuestion(validCloze({ prompt: "{{missing}} and {{port}}" }));
    expect(issueCodes(result)).toContain("E_UNKNOWN_BLANK");
  });

  it("rejects duplicate blank ids", () => {
    const result = parseQuestion(
      validCloze({
        prompt: "{{port}} {{port}}",
        blanks: [
          { id: "port", acceptedAnswers: ["443"] },
          { id: "port", acceptedAnswers: ["8443"] },
        ],
      }),
    );
    expect(issueCodes(result)).toContain("E_DUPLICATE_BLANK_ID");
  });
});

describe("matching question", () => {
  function validMatching(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: "q7",
      type: "matching",
      prompt: "Match these",
      pairs: [
        { id: "p1", left: "A", right: "1" },
        { id: "p2", left: "B", right: "2" },
      ],
      ...overrides,
    };
  }

  it("rejects fewer than 2 pairs", () => {
    expect(
      parseQuestion(validMatching({ pairs: [{ id: "p1", left: "A", right: "1" }] })).success,
    ).toBe(false);
  });

  it("rejects duplicate pair ids", () => {
    const result = parseQuestion(
      validMatching({
        pairs: [
          { id: "same", left: "A", right: "1" },
          { id: "same", left: "B", right: "2" },
        ],
      }),
    );
    expect(issueCodes(result)).toContain("E_DUPLICATE_PAIR_ID");
  });

  it("rejects duplicate right-side values across pairs", () => {
    const result = parseQuestion(
      validMatching({
        pairs: [
          { id: "p1", left: "A", right: "same" },
          { id: "p2", left: "B", right: "same" },
        ],
      }),
    );
    expect(issueCodes(result)).toContain("E_DUPLICATE_RIGHT_VALUE");
  });

  it("rejects a distractor that duplicates a right-side value", () => {
    const result = parseQuestion(validMatching({ distractors: ["1"] }));
    expect(issueCodes(result)).toContain("E_DUPLICATE_RIGHT_VALUE");
  });

  it("accepts unique distractors", () => {
    expect(parseQuestion(validMatching({ distractors: ["3"] })).success).toBe(true);
  });
});

describe("validateQuiz", () => {
  it("returns the quiz with defaults applied", async () => {
    const { validateQuiz } = await import("../../src/schema/public");
    const result = validateQuiz(fixture);
    expect(result.ok).toBe(true);
    expect(result.ok && result.quiz.questions.length).toBeGreaterThan(0);
  });

  it("returns every issue with the codes wqf validate prints", async () => {
    const { validateQuiz } = await import("../../src/schema/public");
    const result = validateQuiz({
      schemaVersion: "1.0",
      id: "x",
      title: "X",
      questions: [validSingleChoice({ correctOptionId: "nope" })],
    });
    expect(result).toEqual({
      ok: false,
      issues: [
        expect.objectContaining({
          code: "E_UNKNOWN_OPTION_ID",
          path: expect.stringMatching(/^questions\[0\]/),
        }),
      ],
    });
  });
});

describe("quiz filters", () => {
  const base = {
    schemaVersion: "1.0",
    id: "filtered",
    title: "Filtered",
    questions: [{ id: "q1", type: "true-false", prompt: "P", correctAnswer: true }],
  };

  it("stores each filter as a list of text values", () => {
    const quiz = QuizDocumentSchema.parse({
      ...base,
      filters: { grade: 7, subject: ["Math", "Physics", "Math"], "school-year": "2026" },
    });
    expect(quiz.filters).toEqual({
      grade: ["7"],
      subject: ["Math", "Physics"],
      "school-year": ["2026"],
    });
    expect(QuizDocumentSchema.parse(base).filters).toBeUndefined();
  });

  it("names a bad filter key in the error", () => {
    const result = validateQuiz({ ...base, filters: { Grade: "7" } });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues).toEqual([
      expect.objectContaining({ code: "E_INVALID_FILTER_KEY", path: "filters.Grade" }),
    ]);
  });

  it("rejects empty values and empty lists", () => {
    expect(QuizDocumentSchema.safeParse({ ...base, filters: { grade: "" } }).success).toBe(false);
    expect(QuizDocumentSchema.safeParse({ ...base, filters: { grade: [] } }).success).toBe(false);
    expect(QuizDocumentSchema.safeParse({ ...base, filters: { grade: true } }).success).toBe(false);
  });
});

describe("quiz lang", () => {
  const base = {
    schemaVersion: "1.0",
    id: "language",
    title: "Language",
    questions: [{ id: "q1", type: "true-false", prompt: "P", correctAnswer: true }],
  };

  it("accepts language tags", () => {
    for (const lang of ["en", "ar", "pt-BR", "zh-Hant", "az-Arab-IR", "ckb"]) {
      expect(QuizDocumentSchema.parse({ ...base, lang }).lang).toBe(lang);
    }
    expect(QuizDocumentSchema.parse(base).lang).toBeUndefined();
  });

  it("rejects text that is not a language tag", () => {
    for (const lang of ["", "Arabic", "en_US", "e", "en-", "ar rtl", "en-a", "de-1", "en-US-US"]) {
      expect(QuizDocumentSchema.safeParse({ ...base, lang }).success).toBe(false);
    }
  });
});
