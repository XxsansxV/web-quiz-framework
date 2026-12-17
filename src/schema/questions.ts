import { z } from "zod";
import { QUESTION_ID_PATTERN, QUESTION_TYPES } from "./constants";
import { unsafeRegexReason } from "./regex-safety";

export { QUESTION_ID_PATTERN, QUESTION_TYPES } from "./constants";
export type { QuestionType } from "./constants";

const SCORING_MODES = ["exact", "partial"] as const;

/** `{ id, text }` entry used by options and ordering items. */
const TextChoiceSchema = z
  .object({
    id: z.string().min(1, "Choice id must not be empty"),
    text: z.string().min(1, "Choice text must not be empty"),
  })
  .strict();

/** Fields shared by every question type. */
export const BaseQuestionSchema = z
  .object({
    id: z.string().regex(QUESTION_ID_PATTERN, "Question id must match ^[a-zA-Z0-9_-]+$"),
    type: z.enum(QUESTION_TYPES),
    title: z.string().min(1).optional(),
    prompt: z.string().min(1, "Question prompt must not be empty"),
    points: z.number().positive().default(1),
    hint: z.string().min(1).optional(),
    explanation: z.string().min(1).optional(),
    tags: z.array(z.string().min(1)).default([]),
    /** Optional pool name; each attempt shows `settings.pools[pool]` of its members. */
    pool: z.string().min(1).optional(),
  })
  .strict();

export type BaseQuestion = z.infer<typeof BaseQuestionSchema>;

/** Reports the first occurrence of each duplicated id at its second position. */
function addDuplicateIdIssues(
  ids: readonly string[],
  path: readonly (string | number)[],
  ctx: z.RefinementCtx,
  diagnosticCode: string,
  label: string,
): void {
  const seen = new Set<string>();
  const reported = new Set<string>();
  ids.forEach((id, index) => {
    if (seen.has(id) && !reported.has(id)) {
      reported.add(id);
      ctx.addIssue({
        code: "custom",
        path: [...path, index, "id"],
        message: `Duplicate ${label} id "${id}"`,
        params: { diagnosticCode },
      });
    }
    seen.add(id);
  });
}

export const SingleChoiceQuestionSchema = BaseQuestionSchema.extend({
  type: z.literal("single-choice"),
  options: z.array(TextChoiceSchema).min(2, '"single-choice" requires at least 2 options'),
  correctOptionId: z.string().min(1),
}).superRefine((question, ctx) => {
  addDuplicateIdIssues(
    question.options.map((option) => option.id),
    ["options"],
    ctx,
    "E_DUPLICATE_OPTION_ID",
    "option",
  );
  if (!question.options.some((option) => option.id === question.correctOptionId)) {
    ctx.addIssue({
      code: "custom",
      path: ["correctOptionId"],
      message: `correctOptionId "${question.correctOptionId}" does not match any option id`,
      params: { diagnosticCode: "E_UNKNOWN_OPTION_ID" },
    });
  }
});

export type SingleChoiceQuestion = z.infer<typeof SingleChoiceQuestionSchema>;

export const MultiSelectQuestionSchema = BaseQuestionSchema.extend({
  type: z.literal("multi-select"),
  options: z.array(TextChoiceSchema).min(2, '"multi-select" requires at least 2 options'),
  correctOptionIds: z.array(z.string().min(1)).min(1, "correctOptionIds must not be empty"),
  scoring: z.enum(SCORING_MODES).default("exact"),
}).superRefine((question, ctx) => {
  addDuplicateIdIssues(
    question.options.map((option) => option.id),
    ["options"],
    ctx,
    "E_DUPLICATE_OPTION_ID",
    "option",
  );
  addDuplicateIdIssues(
    question.correctOptionIds,
    ["correctOptionIds"],
    ctx,
    "E_DUPLICATE_CORRECT_OPTION_ID",
    "correct option",
  );
  question.correctOptionIds.forEach((id, index) => {
    if (!question.options.some((option) => option.id === id)) {
      ctx.addIssue({
        code: "custom",
        path: ["correctOptionIds", index],
        message: `correctOptionIds[${index}] "${id}" does not match any option id`,
        params: { diagnosticCode: "E_UNKNOWN_OPTION_ID" },
      });
    }
  });
});

export type MultiSelectQuestion = z.infer<typeof MultiSelectQuestionSchema>;

export const TrueFalseLabelsSchema = z
  .object({
    true: z.string().min(1),
    false: z.string().min(1),
  })
  .strict();

export const TrueFalseQuestionSchema = BaseQuestionSchema.extend({
  type: z.literal("true-false"),
  correctAnswer: z.boolean(),
  labels: TrueFalseLabelsSchema.default({ true: "True", false: "False" }),
});

export type TrueFalseQuestion = z.infer<typeof TrueFalseQuestionSchema>;

export const ShortAnswerQuestionSchema = BaseQuestionSchema.extend({
  type: z.literal("short-answer"),
  acceptedAnswers: z.array(z.string().min(1)).default([]),
  regexPattern: z.string().min(1).optional(),
  caseSensitive: z.boolean().default(false),
  trimWhitespace: z.boolean().default(true),
  normalizeWhitespace: z.boolean().default(true),
  placeholder: z.string().min(1).optional(),
}).superRefine((question, ctx) => {
  if (question.acceptedAnswers.length === 0 && question.regexPattern === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["acceptedAnswers"],
      message: "short-answer requires at least one accepted answer or a regexPattern",
      params: { diagnosticCode: "E_ANSWER_REQUIRED" },
    });
  }
  if (question.regexPattern !== undefined) {
    let valid = true;
    try {
      new RegExp(question.regexPattern);
    } catch (error) {
      valid = false;
      ctx.addIssue({
        code: "custom",
        path: ["regexPattern"],
        message: `Invalid regular expression: ${error instanceof Error ? error.message : String(error)}`,
        params: { diagnosticCode: "E_INVALID_REGEX" },
      });
    }
    const unsafe = valid ? unsafeRegexReason(question.regexPattern) : undefined;
    if (unsafe !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["regexPattern"],
        message: `Unsafe regular expression: ${unsafe}. A pattern like this can freeze the learner's browser; simplify it or list the accepted answers instead`,
        params: { diagnosticCode: "E_UNSAFE_REGEX" },
      });
    }
  }
});

export type ShortAnswerQuestion = z.infer<typeof ShortAnswerQuestionSchema>;

export const RubricCriterionSchema = z
  .object({
    id: z.string().min(1),
    criterion: z.string().min(1),
    points: z.number().positive(),
  })
  .strict();

export type RubricCriterion = z.infer<typeof RubricCriterionSchema>;

export const KeywordSchema = z
  .object({
    term: z.string().min(1),
    weight: z.number().positive().default(1),
    caseSensitive: z.boolean().default(false),
  })
  .strict();

export type Keyword = z.infer<typeof KeywordSchema>;

const LONG_ANSWER_GRADING_MODES = ["self-assessment", "keyword"] as const;

export const LongAnswerQuestionSchema = BaseQuestionSchema.extend({
  type: z.literal("long-answer"),
  gradingMode: z.enum(LONG_ANSWER_GRADING_MODES).default("self-assessment"),
  sampleAnswer: z.string().min(1).optional(),
  rubric: z.array(RubricCriterionSchema).optional(),
  keywords: z.array(KeywordSchema).optional(),
  minWords: z.number().int().min(0).optional(),
  maxWords: z.number().int().min(0).optional(),
  placeholder: z.string().min(1).optional(),
}).superRefine((question, ctx) => {
  if (question.gradingMode === "self-assessment" && question.sampleAnswer === undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["sampleAnswer"],
      message: 'sampleAnswer is required when gradingMode is "self-assessment"',
      params: { diagnosticCode: "E_SAMPLE_ANSWER_REQUIRED" },
    });
  }
  if (
    question.gradingMode === "keyword" &&
    (question.keywords === undefined || question.keywords.length === 0)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["keywords"],
      message: 'keywords must be a non-empty array when gradingMode is "keyword"',
      params: { diagnosticCode: "E_KEYWORDS_REQUIRED" },
    });
  }
  if (question.rubric !== undefined) {
    addDuplicateIdIssues(
      question.rubric.map((criterion) => criterion.id),
      ["rubric"],
      ctx,
      "E_DUPLICATE_RUBRIC_ID",
      "rubric criterion",
    );
    const total = question.rubric.reduce((sum, criterion) => sum + criterion.points, 0);
    if (Math.abs(total - question.points) > 1e-9) {
      ctx.addIssue({
        code: "custom",
        path: ["rubric"],
        message: `Rubric points total (${total}) must equal question points (${question.points})`,
        params: { diagnosticCode: "E_RUBRIC_TOTAL_MISMATCH" },
      });
    }
  }
  if (
    question.minWords !== undefined &&
    question.maxWords !== undefined &&
    question.maxWords < question.minWords
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["maxWords"],
      message: `maxWords (${question.maxWords}) must be greater than or equal to minWords (${question.minWords})`,
      params: { diagnosticCode: "E_INVALID_WORD_BOUNDS" },
    });
  }
});

export type LongAnswerQuestion = z.infer<typeof LongAnswerQuestionSchema>;

export const OrderingQuestionSchema = BaseQuestionSchema.extend({
  type: z.literal("ordering"),
  items: z.array(TextChoiceSchema).min(2, '"ordering" requires at least 2 items'),
  correctOrder: z.array(z.string().min(1)).optional(),
  scoring: z.enum(SCORING_MODES).default("exact"),
}).superRefine((question, ctx) => {
  addDuplicateIdIssues(
    question.items.map((item) => item.id),
    ["items"],
    ctx,
    "E_DUPLICATE_ITEM_ID",
    "item",
  );
  if (question.correctOrder !== undefined) {
    const itemIds = new Set(question.items.map((item) => item.id));
    const order = question.correctOrder;
    const isPermutation =
      order.length === question.items.length &&
      new Set(order).size === order.length &&
      order.every((id) => itemIds.has(id));
    if (!isPermutation) {
      ctx.addIssue({
        code: "custom",
        path: ["correctOrder"],
        message: "correctOrder must be an exact permutation of items[].id",
        params: { diagnosticCode: "E_INVALID_CORRECT_ORDER" },
      });
    }
  }
});

export type OrderingQuestion = z.infer<typeof OrderingQuestionSchema>;

export const MatchingPairSchema = z
  .object({
    id: z.string().min(1),
    left: z.string().min(1),
    right: z.string().min(1),
  })
  .strict();

export const MatchingQuestionSchema = BaseQuestionSchema.extend({
  type: z.literal("matching"),
  pairs: z.array(MatchingPairSchema).min(2, '"matching" requires at least 2 pairs'),
  distractors: z.array(z.string().min(1)).default([]),
  scoring: z.enum(SCORING_MODES).default("exact"),
}).superRefine((question, ctx) => {
  addDuplicateIdIssues(
    question.pairs.map((pair) => pair.id),
    ["pairs"],
    ctx,
    "E_DUPLICATE_PAIR_ID",
    "pair",
  );

  const seenRight = new Set<string>();
  question.pairs.forEach((pair, index) => {
    if (seenRight.has(pair.right)) {
      ctx.addIssue({
        code: "custom",
        path: ["pairs", index, "right"],
        message: `Duplicate right-side value "${pair.right}"; right-side values must be unique across pairs and distractors`,
        params: { diagnosticCode: "E_DUPLICATE_RIGHT_VALUE" },
      });
    }
    seenRight.add(pair.right);
  });
  question.distractors.forEach((distractor, index) => {
    if (seenRight.has(distractor)) {
      ctx.addIssue({
        code: "custom",
        path: ["distractors", index],
        message: `Distractor "${distractor}" duplicates a right-side value; right-side values must be unique`,
        params: { diagnosticCode: "E_DUPLICATE_RIGHT_VALUE" },
      });
    }
    seenRight.add(distractor);
  });
});

export type MatchingQuestion = z.infer<typeof MatchingQuestionSchema>;

/** A command whose output the learner must identify. */
export const TerminalOutputQuestionSchema = BaseQuestionSchema.extend({
  type: z.literal("terminal-output"),
  shell: z.string().min(1).default("bash"),
  command: z.string().min(1),
  options: z.array(TextChoiceSchema).min(2, '"terminal-output" requires at least 2 options'),
  correctOptionId: z.string().min(1),
}).superRefine((question, ctx) => {
  addDuplicateIdIssues(
    question.options.map((option) => option.id),
    ["options"],
    ctx,
    "E_DUPLICATE_OPTION_ID",
    "option",
  );
  if (!question.options.some((option) => option.id === question.correctOptionId)) {
    ctx.addIssue({
      code: "custom",
      path: ["correctOptionId"],
      message: `correctOptionId "${question.correctOptionId}" does not match any option id`,
      params: { diagnosticCode: "E_UNKNOWN_OPTION_ID" },
    });
  }
});

export type TerminalOutputQuestion = z.infer<typeof TerminalOutputQuestionSchema>;

export const ClozeBlankSchema = z
  .object({
    id: z.string().min(1),
    acceptedAnswers: z.array(z.string().min(1)).min(1),
    caseSensitive: z.boolean().default(false),
    placeholder: z.string().min(1).optional(),
  })
  .strict();

export type ClozeBlank = z.infer<typeof ClozeBlankSchema>;

const CLOZE_MARKER = /\{\{([^{}]+)\}\}/g;

/** Fill-in-the-blank question: `prompt` contains `{{blankId}}` markers. */
export const ClozeQuestionSchema = BaseQuestionSchema.extend({
  type: z.literal("cloze"),
  blanks: z.array(ClozeBlankSchema).min(1),
  scoring: z.enum(SCORING_MODES).default("partial"),
}).superRefine((question, ctx) => {
  addDuplicateIdIssues(
    question.blanks.map((blank) => blank.id),
    ["blanks"],
    ctx,
    "E_DUPLICATE_BLANK_ID",
    "blank",
  );
  const markers = [...question.prompt.matchAll(CLOZE_MARKER)].map((match) => match[1]);
  const blankIds = new Set(question.blanks.map((blank) => blank.id));
  for (const blank of question.blanks) {
    if (!markers.includes(blank.id)) {
      ctx.addIssue({
        code: "custom",
        path: ["blanks", question.blanks.indexOf(blank), "id"],
        message: `Blank "${blank.id}" is never referenced as {{${blank.id}}} in the prompt`,
        params: { diagnosticCode: "E_UNUSED_BLANK" },
      });
    }
  }
  for (const marker of markers) {
    if (marker !== undefined && !blankIds.has(marker)) {
      ctx.addIssue({
        code: "custom",
        path: ["prompt"],
        message: `Prompt marker {{${marker}}} has no matching blank definition`,
        params: { diagnosticCode: "E_UNKNOWN_BLANK" },
      });
    }
  }
});

export type ClozeQuestion = z.infer<typeof ClozeQuestionSchema>;

/** Discriminated union of all question types, keyed on `type`. */
export const QuestionSchema = z.discriminatedUnion("type", [
  SingleChoiceQuestionSchema,
  MultiSelectQuestionSchema,
  TrueFalseQuestionSchema,
  ShortAnswerQuestionSchema,
  LongAnswerQuestionSchema,
  OrderingQuestionSchema,
  MatchingQuestionSchema,
  TerminalOutputQuestionSchema,
  ClozeQuestionSchema,
]);

export type Question = z.infer<typeof QuestionSchema>;
