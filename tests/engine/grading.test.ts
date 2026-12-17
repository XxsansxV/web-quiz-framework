import { describe, expect, it } from "vitest";
import { MAX_REGEX_INPUT_LENGTH } from "../../src/schema/constants";
import {
  gradeCloze,
  gradeLongAnswer,
  gradeMatching,
  gradeMultiSelect,
  gradeOrdering,
  gradeQuestion,
  gradeShortAnswer,
  gradeSingleChoice,
  gradeTerminalOutput,
  gradeTrueFalse,
  normalizeShortAnswer,
} from "../../src/engine/grading";
import type {
  Answer,
  ClozeAnswer,
  LongAnswerAnswer,
  ShortAnswerAnswer,
} from "../../src/engine/grading/common";
import {
  ClozeQuestionSchema,
  LongAnswerQuestionSchema,
  MatchingQuestionSchema,
  MultiSelectQuestionSchema,
  OrderingQuestionSchema,
  ShortAnswerQuestionSchema,
  SingleChoiceQuestionSchema,
  TerminalOutputQuestionSchema,
  TrueFalseQuestionSchema,
} from "../../src/schema";
import type {
  ClozeQuestion,
  LongAnswerQuestion,
  MatchingQuestion,
  MultiSelectQuestion,
  OrderingQuestion,
  Question,
  ShortAnswerQuestion,
  SingleChoiceQuestion,
  TerminalOutputQuestion,
  TrueFalseQuestion,
} from "../../src/schema";

function singleChoice(overrides: Record<string, unknown> = {}): SingleChoiceQuestion {
  return SingleChoiceQuestionSchema.parse({
    id: "q1",
    type: "single-choice",
    prompt: "Pick one",
    options: [
      { id: "a", text: "A" },
      { id: "b", text: "B" },
    ],
    correctOptionId: "a",
    ...overrides,
  });
}

function multiSelect(overrides: Record<string, unknown> = {}): MultiSelectQuestion {
  return MultiSelectQuestionSchema.parse({
    id: "q2",
    type: "multi-select",
    prompt: "Pick some",
    points: 2,
    options: [
      { id: "a", text: "A" },
      { id: "b", text: "B" },
      { id: "c", text: "C" },
      { id: "d", text: "D" },
    ],
    correctOptionIds: ["a", "b"],
    ...overrides,
  });
}

function trueFalse(overrides: Record<string, unknown> = {}): TrueFalseQuestion {
  return TrueFalseQuestionSchema.parse({
    id: "q3",
    type: "true-false",
    prompt: "True or false?",
    correctAnswer: true,
    ...overrides,
  });
}

function shortAnswer(overrides: Record<string, unknown> = {}): ShortAnswerQuestion {
  return ShortAnswerQuestionSchema.parse({
    id: "q4",
    type: "short-answer",
    prompt: "Type it",
    acceptedAnswers: ["Content-Type"],
    ...overrides,
  });
}

function longAnswer(overrides: Record<string, unknown> = {}): LongAnswerQuestion {
  return LongAnswerQuestionSchema.parse({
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
  });
}

function ordering(overrides: Record<string, unknown> = {}): OrderingQuestion {
  return OrderingQuestionSchema.parse({
    id: "q6",
    type: "ordering",
    prompt: "Order these",
    points: 4,
    scoring: "partial",
    items: [
      { id: "a", text: "A" },
      { id: "b", text: "B" },
      { id: "c", text: "C" },
      { id: "d", text: "D" },
    ],
    ...overrides,
  });
}

function matching(overrides: Record<string, unknown> = {}): MatchingQuestion {
  return MatchingQuestionSchema.parse({
    id: "q7",
    type: "matching",
    prompt: "Match these",
    points: 3,
    scoring: "partial",
    pairs: [
      { id: "p1", left: "A", right: "1" },
      { id: "p2", left: "B", right: "2" },
      { id: "p3", left: "C", right: "3" },
    ],
    ...overrides,
  });
}

describe("gradeSingleChoice", () => {
  it("awards full points for the correct option", () => {
    expect(
      gradeSingleChoice(singleChoice(), { type: "single-choice", selectedOptionId: "a" }),
    ).toMatchObject({ status: "correct", points: 1, maxPoints: 1 });
  });

  it("awards zero for a wrong option", () => {
    expect(
      gradeSingleChoice(singleChoice(), { type: "single-choice", selectedOptionId: "b" }),
    ).toMatchObject({ status: "incorrect", points: 0 });
  });

  it("treats a null selection as unanswered", () => {
    expect(
      gradeSingleChoice(singleChoice(), { type: "single-choice", selectedOptionId: null }),
    ).toMatchObject({ status: "unanswered", points: 0 });
  });

  it("treats a missing answer as unanswered", () => {
    expect(gradeSingleChoice(singleChoice(), undefined).status).toBe("unanswered");
  });

  it("treats an unknown option id as incorrect", () => {
    expect(
      gradeSingleChoice(singleChoice(), { type: "single-choice", selectedOptionId: "zzz" }).status,
    ).toBe("incorrect");
  });
});

describe("gradeTrueFalse", () => {
  it("awards full points for the correct boolean", () => {
    expect(
      gradeTrueFalse(trueFalse(), { type: "true-false", selectedBoolean: true }),
    ).toMatchObject({ status: "correct", points: 1 });
  });

  it("awards zero for the wrong boolean", () => {
    expect(gradeTrueFalse(trueFalse(), { type: "true-false", selectedBoolean: false }).status).toBe(
      "incorrect",
    );
  });

  it("treats null as unanswered", () => {
    expect(gradeTrueFalse(trueFalse(), { type: "true-false", selectedBoolean: null }).status).toBe(
      "unanswered",
    );
  });
});

describe("gradeMultiSelect", () => {
  it("awards full points in exact mode when the sets match (order/duplicates ignored)", () => {
    expect(
      gradeMultiSelect(multiSelect({ scoring: "exact" }), {
        type: "multi-select",
        selectedOptionIds: ["b", "a", "a"],
      }),
    ).toMatchObject({ status: "correct", points: 2 });
  });

  it("awards zero in exact mode for a subset", () => {
    expect(
      gradeMultiSelect(multiSelect({ scoring: "exact" }), {
        type: "multi-select",
        selectedOptionIds: ["a"],
      }).points,
    ).toBe(0);
  });

  it("awards zero in exact mode for a superset", () => {
    expect(
      gradeMultiSelect(multiSelect({ scoring: "exact" }), {
        type: "multi-select",
        selectedOptionIds: ["a", "b", "c"],
      }).points,
    ).toBe(0);
  });

  it("awards proportional credit in partial mode", () => {
    expect(
      gradeMultiSelect(multiSelect({ scoring: "partial" }), {
        type: "multi-select",
        selectedOptionIds: ["a"],
      }),
    ).toMatchObject({ status: "partial", points: 1 });
  });

  it("subtracts wrong selections in partial mode", () => {
    expect(
      gradeMultiSelect(multiSelect({ scoring: "partial" }), {
        type: "multi-select",
        selectedOptionIds: ["a", "b", "c"],
      }).points,
    ).toBe(1);
  });

  it("never goes below zero when more wrong than right options are selected", () => {
    expect(
      gradeMultiSelect(multiSelect({ scoring: "partial" }), {
        type: "multi-select",
        selectedOptionIds: ["c", "d"],
      }).points,
    ).toBe(0);
  });

  it("reports missed and incorrect options", () => {
    const result = gradeMultiSelect(multiSelect({ scoring: "partial" }), {
      type: "multi-select",
      selectedOptionIds: ["a", "c"],
    });
    expect(result.details).toEqual({
      missedOptionIds: ["b"],
      incorrectOptionIds: ["c"],
    });
  });

  it("treats an empty selection as unanswered", () => {
    expect(
      gradeMultiSelect(multiSelect(), { type: "multi-select", selectedOptionIds: [] }).status,
    ).toBe("unanswered");
  });
});

describe("gradeShortAnswer", () => {
  it("normalizes case and whitespace by default", () => {
    expect(
      gradeShortAnswer(shortAnswer(), { type: "short-answer", text: "  content-type  " }),
    ).toMatchObject({ status: "correct", details: { matchedBy: "accepted-answer" } });
  });

  it("respects caseSensitive: true", () => {
    const question = shortAnswer({ caseSensitive: true });
    expect(gradeShortAnswer(question, { type: "short-answer", text: "content-type" }).points).toBe(
      0,
    );
    expect(gradeShortAnswer(question, { type: "short-answer", text: "Content-Type" }).points).toBe(
      1,
    );
  });

  it("does not trim when trimWhitespace is false", () => {
    const question = shortAnswer({ trimWhitespace: false });
    expect(gradeShortAnswer(question, { type: "short-answer", text: " Content-Type" }).points).toBe(
      0,
    );
  });

  it("does not collapse whitespace when normalizeWhitespace is false", () => {
    const question = shortAnswer({
      acceptedAnswers: ["content type"],
      normalizeWhitespace: false,
    });
    expect(gradeShortAnswer(question, { type: "short-answer", text: "content  type" }).points).toBe(
      0,
    );
    expect(gradeShortAnswer(question, { type: "short-answer", text: "content type" }).points).toBe(
      1,
    );
  });

  it("does not run the regex on answers longer than MAX_REGEX_INPUT_LENGTH", () => {
    const question = shortAnswer({ acceptedAnswers: [], regexPattern: "^a+$" });
    const fits = "a".repeat(MAX_REGEX_INPUT_LENGTH);
    expect(gradeShortAnswer(question, { type: "short-answer", text: fits }).status).toBe("correct");
    expect(gradeShortAnswer(question, { type: "short-answer", text: `${fits}a` }).status).toBe(
      "incorrect",
    );
  });

  it("still accepts a listed answer longer than the regex input cap", () => {
    const long = "x".repeat(MAX_REGEX_INPUT_LENGTH + 10);
    const question = shortAnswer({ acceptedAnswers: [long], regexPattern: "^y$" });
    expect(gradeShortAnswer(question, { type: "short-answer", text: long }).status).toBe("correct");
  });

  it("matches the regex case-insensitively unless caseSensitive", () => {
    const question = shortAnswer({ acceptedAnswers: [], regexPattern: "^foo\\d+$" });
    expect(gradeShortAnswer(question, { type: "short-answer", text: "FOO123" })).toMatchObject({
      status: "correct",
      details: { matchedBy: "regex" },
    });
    expect(
      gradeShortAnswer(
        shortAnswer({ acceptedAnswers: [], regexPattern: "^foo\\d+$", caseSensitive: true }),
        {
          type: "short-answer",
          text: "FOO123",
        },
      ).points,
    ).toBe(0);
  });

  it("treats blank text as unanswered", () => {
    expect(gradeShortAnswer(shortAnswer(), { type: "short-answer", text: "   " }).status).toBe(
      "unanswered",
    );
  });

  it("exposes the normalization helper", () => {
    expect(
      normalizeShortAnswer("  A  B  ", {
        caseSensitive: false,
        trimWhitespace: true,
        normalizeWhitespace: true,
      }),
    ).toBe("a b");
  });
});

describe("gradeLongAnswer", () => {
  it("marks a valid answer as needing self-review before confirmation", () => {
    expect(
      gradeLongAnswer(longAnswer(), { type: "long-answer", text: "Enough words here" }),
    ).toMatchObject({ status: "needs-self-review", points: 0 });
  });

  it("scores checked rubric criteria", () => {
    expect(
      gradeLongAnswer(longAnswer(), {
        type: "long-answer",
        text: "Enough words here",
        selfAssessment: { kind: "rubric", checkedCriterionIds: ["r1"] },
      }),
    ).toMatchObject({ status: "partial", points: 2 });
  });

  it("awards full points when every rubric criterion is checked", () => {
    expect(
      gradeLongAnswer(longAnswer(), {
        type: "long-answer",
        text: "Enough words here",
        selfAssessment: { kind: "rubric", checkedCriterionIds: ["r1", "r2", "r2"] },
      }),
    ).toMatchObject({ status: "correct", points: 4 });
  });

  it("ignores unknown rubric criterion ids", () => {
    expect(
      gradeLongAnswer(longAnswer(), {
        type: "long-answer",
        text: "Enough words here",
        selfAssessment: { kind: "rubric", checkedCriterionIds: ["nope"] },
      }).points,
    ).toBe(0);
  });

  it("caps rubric points at the question total", () => {
    expect(
      gradeLongAnswer(longAnswer(), {
        type: "long-answer",
        text: "Enough words here",
        selfAssessment: { kind: "rubric", checkedCriterionIds: ["r1", "r2"] },
      }).points,
    ).toBe(4);
  });

  it("scores the three-tier rating when no rubric exists", () => {
    const question = longAnswer({ rubric: undefined });
    expect(
      gradeLongAnswer(question, {
        type: "long-answer",
        text: "Enough words here",
        selfAssessment: { kind: "rating", rating: "met" },
      }).points,
    ).toBe(4);
    expect(
      gradeLongAnswer(question, {
        type: "long-answer",
        text: "Enough words here",
        selfAssessment: { kind: "rating", rating: "partially-met" },
      }).points,
    ).toBe(2);
    expect(
      gradeLongAnswer(question, {
        type: "long-answer",
        text: "Enough words here",
        selfAssessment: { kind: "rating", rating: "not-met" },
      }).points,
    ).toBe(0);
  });

  it("rejects answers below minWords", () => {
    const result = gradeLongAnswer(longAnswer({ minWords: 5 }), {
      type: "long-answer",
      text: "too short",
    });
    expect(result).toMatchObject({ status: "incorrect", points: 0 });
    expect(result.details).toMatchObject({ wordCount: 2, wordCountValid: false });
  });

  it("rejects answers above maxWords", () => {
    expect(
      gradeLongAnswer(longAnswer({ maxWords: 2 }), {
        type: "long-answer",
        text: "one two three",
      }).status,
    ).toBe("incorrect");
  });

  it("treats blank text as unanswered", () => {
    expect(gradeLongAnswer(longAnswer(), { type: "long-answer", text: "  " }).status).toBe(
      "unanswered",
    );
  });

  it("scores weighted keyword matches in keyword mode", () => {
    const question = longAnswer({
      gradingMode: "keyword",
      sampleAnswer: undefined,
      rubric: undefined,
      keywords: [
        { term: "caching", weight: 2 },
        { term: "invalidation", weight: 1 },
      ],
    });
    const result = gradeLongAnswer(question, {
      type: "long-answer",
      text: "Caching helps.",
    });
    expect(result).toMatchObject({ status: "partial", points: 2.6667 });
    expect(result.details).toMatchObject({
      matchedKeywordTerms: ["caching"],
      missedKeywordTerms: ["invalidation"],
    });
  });

  it("awards full points when every keyword matches", () => {
    expect(
      gradeLongAnswer(
        longAnswer({
          gradingMode: "keyword",
          sampleAnswer: undefined,
          rubric: undefined,
          keywords: [{ term: "cache" }, { term: "validation" }],
        }),
        { type: "long-answer", text: "cache validation" },
      ),
    ).toMatchObject({ status: "correct", points: 4 });
  });

  it("respects caseSensitive keywords", () => {
    const question = longAnswer({
      gradingMode: "keyword",
      sampleAnswer: undefined,
      rubric: undefined,
      keywords: [{ term: "HTTP", caseSensitive: true }],
    });
    expect(gradeLongAnswer(question, { type: "long-answer", text: "http" }).points).toBe(0);
    expect(gradeLongAnswer(question, { type: "long-answer", text: "HTTP" }).points).toBe(4);
  });

  it("matches whole words and phrases only", () => {
    const question = longAnswer({
      gradingMode: "keyword",
      sampleAnswer: undefined,
      rubric: undefined,
      keywords: [{ term: "cat" }, { term: "cache invalidation" }],
    });
    expect(gradeLongAnswer(question, { type: "long-answer", text: "concatenate" }).points).toBe(0);
    expect(gradeLongAnswer(question, { type: "long-answer", text: "a cat" }).points).toBe(2);
    expect(
      gradeLongAnswer(question, { type: "long-answer", text: "cache invalidation matters" }).points,
    ).toBe(2);
  });
});

describe("gradeOrdering", () => {
  it("awards full points for the exact order", () => {
    expect(
      gradeOrdering(ordering(), { type: "ordering", order: ["a", "b", "c", "d"] }),
    ).toMatchObject({ status: "correct", points: 4 });
  });

  it("awards position-based partial credit", () => {
    expect(
      gradeOrdering(ordering(), { type: "ordering", order: ["b", "a", "c", "d"] }),
    ).toMatchObject({ status: "partial", points: 2 });
  });

  it("awards zero in exact mode for one misplaced item", () => {
    expect(
      gradeOrdering(ordering({ scoring: "exact" }), {
        type: "ordering",
        order: ["b", "a", "c", "d"],
      }).points,
    ).toBe(0);
  });

  it("scores a short order by matching positions", () => {
    expect(gradeOrdering(ordering(), { type: "ordering", order: ["a"] }).points).toBe(1);
  });

  it("uses an explicit correctOrder when provided", () => {
    const question = ordering({ correctOrder: ["d", "c", "b", "a"] });
    expect(gradeOrdering(question, { type: "ordering", order: ["d", "c", "b", "a"] }).status).toBe(
      "correct",
    );
  });

  it("treats an empty order as unanswered", () => {
    expect(gradeOrdering(ordering(), { type: "ordering", order: [] }).status).toBe("unanswered");
  });
});

describe("gradeMatching", () => {
  it("awards full points when all pairs match", () => {
    expect(
      gradeMatching(matching(), {
        type: "matching",
        matches: { p1: "1", p2: "2", p3: "3" },
      }),
    ).toMatchObject({ status: "correct", points: 3 });
  });

  it("awards proportional credit in partial mode", () => {
    const result = gradeMatching(matching(), {
      type: "matching",
      matches: { p1: "1", p2: "2", p3: "wrong" },
    });
    expect(result).toMatchObject({ status: "partial", points: 2 });
    expect(result.details?.correctPairIds).toEqual(["p1", "p2"]);
  });

  it("awards zero in exact mode when one pair is wrong", () => {
    expect(
      gradeMatching(matching({ scoring: "exact" }), {
        type: "matching",
        matches: { p1: "1", p2: "2", p3: "3x" },
      }).points,
    ).toBe(0);
  });

  it("treats a distractor choice as incorrect for that pair", () => {
    expect(
      gradeMatching(matching(), {
        type: "matching",
        matches: { p1: "1", p2: "extra", p3: "3" },
      }).points,
    ).toBe(2);
  });

  it("treats no matches as unanswered", () => {
    expect(gradeMatching(matching(), { type: "matching", matches: {} }).status).toBe("unanswered");
  });
});

describe("gradeQuestion", () => {
  it("dispatches to the matching grader", () => {
    expect(
      gradeQuestion(singleChoice(), { type: "single-choice", selectedOptionId: "a" }).status,
    ).toBe("correct");
  });

  it("treats an answer of the wrong type as unanswered", () => {
    expect(
      gradeQuestion(singleChoice(), { type: "multi-select", selectedOptionIds: ["a"] }).status,
    ).toBe("unanswered");
  });
});

function terminalOutput(overrides: Record<string, unknown> = {}): TerminalOutputQuestion {
  return TerminalOutputQuestionSchema.parse({
    id: "q8",
    type: "terminal-output",
    prompt: "What does it print?",
    command: "echo hi",
    options: [
      { id: "a", text: "hi" },
      { id: "b", text: "bye" },
    ],
    correctOptionId: "a",
    ...overrides,
  });
}

function cloze(overrides: Record<string, unknown> = {}): ClozeQuestion {
  return ClozeQuestionSchema.parse({
    id: "q9",
    type: "cloze",
    prompt: "Port {{port}} and protocol {{proto}}.",
    points: 4,
    blanks: [
      { id: "port", acceptedAnswers: ["443"] },
      { id: "proto", acceptedAnswers: ["https", "HTTP"] },
    ],
    ...overrides,
  });
}

describe("gradeTerminalOutput", () => {
  it("awards full points for the correct output", () => {
    expect(
      gradeTerminalOutput(terminalOutput(), { type: "terminal-output", selectedOptionId: "a" }),
    ).toMatchObject({ status: "correct", points: 1 });
  });

  it("awards zero for a wrong output", () => {
    expect(
      gradeTerminalOutput(terminalOutput(), { type: "terminal-output", selectedOptionId: "b" })
        .points,
    ).toBe(0);
  });

  it("treats null as unanswered", () => {
    expect(
      gradeTerminalOutput(terminalOutput(), { type: "terminal-output", selectedOptionId: null })
        .status,
    ).toBe("unanswered");
  });
});

describe("gradeCloze", () => {
  it("scores every correct blank", () => {
    expect(
      gradeCloze(cloze(), { type: "cloze", responses: { port: "443", proto: "HTTPS" } }),
    ).toMatchObject({ status: "correct", points: 4 });
  });

  it("gives partial credit per blank", () => {
    const result = gradeCloze(cloze(), {
      type: "cloze",
      responses: { port: "443", proto: "ftp" },
    });
    expect(result).toMatchObject({ status: "partial", points: 2 });
    expect(result.details?.correctBlankIds).toEqual(["port"]);
  });

  it("requires every blank in exact mode", () => {
    expect(
      gradeCloze(cloze({ scoring: "exact" }), {
        type: "cloze",
        responses: { port: "443", proto: "ftp" },
      }).points,
    ).toBe(0);
  });

  it("normalizes whitespace, ignores case by default, and respects caseSensitive", () => {
    expect(
      gradeCloze(cloze(), { type: "cloze", responses: { port: " 443 ", proto: "http" } }).points,
    ).toBe(4);
    expect(
      gradeCloze(
        cloze({
          blanks: [
            { id: "port", acceptedAnswers: ["443"] },
            { id: "proto", acceptedAnswers: ["HTTP"], caseSensitive: true },
          ],
        }),
        { type: "cloze", responses: { port: "443", proto: "http" } },
      ).points,
    ).toBe(2);
  });

  it("treats empty responses as unanswered", () => {
    expect(
      gradeCloze(cloze(), { type: "cloze", responses: { port: "", proto: "  " } }).status,
    ).toBe("unanswered");
  });
});

describe("malformed answers", () => {
  // Answers can come from storage, a request, or other code: the wrong shape
  // grades as unanswered instead of throwing.
  const malformed = <T extends Answer = Answer>(value: object): T => value as unknown as T;

  it("grades malformed text answers as unanswered in the text graders", () => {
    expect(
      gradeShortAnswer(
        shortAnswer(),
        malformed<ShortAnswerAnswer>({ type: "short-answer", text: 42 }),
      ).status,
    ).toBe("unanswered");
    expect(
      gradeLongAnswer(longAnswer(), malformed<LongAnswerAnswer>({ type: "long-answer", text: 42 }))
        .status,
    ).toBe("unanswered");
    expect(
      gradeCloze(cloze(), malformed<ClozeAnswer>({ type: "cloze", responses: { port: 42 } }))
        .status,
    ).toBe("unanswered");
    expect(
      gradeCloze(cloze(), malformed<ClozeAnswer>({ type: "cloze", responses: "443" })).status,
    ).toBe("unanswered");
  });

  it("makes gradeQuestion treat any malformed answer as unanswered", () => {
    const cases: [Question, object][] = [
      [shortAnswer(), { type: "short-answer", text: 42 }],
      [longAnswer(), { type: "long-answer", text: ["x"] }],
      [cloze(), { type: "cloze", responses: { port: 42 } }],
      [singleChoice(), { type: "single-choice", selectedOptionId: 1 }],
      [multiSelect(), { type: "multi-select", selectedOptionIds: "a" }],
      [ordering(), { type: "ordering", orderedItemIds: null }],
      [matching(), { type: "matching", pairs: 7 }],
    ];
    for (const [question, answer] of cases) {
      expect(gradeQuestion(question, malformed(answer)).status).toBe("unanswered");
    }
  });
});
