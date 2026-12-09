import { z } from "zod";
import { COLOR_SCHEMES, StylesheetPathsSchema, THEME_NAMES } from "./config";
import { QuestionSchema } from "./questions";

/** The only canonical schema version supported in v1. */
export const SCHEMA_VERSION = "1.0" as const;

/** Quiz ids and slugs are kebab-case. */
export const QUIZ_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const FEEDBACK_MODES = ["immediate", "deferred"] as const;
export type FeedbackMode = (typeof FEEDBACK_MODES)[number];

export const LAYOUTS = ["paginated", "scroll"] as const;
export type QuizLayout = (typeof LAYOUTS)[number];

/** Behavioral and presentation options (`quiz.settings`). */
export const QuizSettingsSchema = z
  .object({
    defaultFeedbackMode: z.enum(FEEDBACK_MODES).default("immediate"),
    allowFeedbackModeToggle: z.boolean().default(true),
    shuffleQuestions: z.boolean().default(false),
    shuffleOptions: z.boolean().default(false),
    passingScore: z.number().min(0).max(100).default(70),
    showCorrectAnswer: z.boolean().default(true),
    allowRetry: z.boolean().default(true),
    layout: z.enum(LAYOUTS).default("paginated"),
    theme: z.enum(THEME_NAMES).default("default"),
    /** Overrides the site color scheme for this quiz. */
    colorScheme: z.enum(COLOR_SCHEMES).optional(),
    /** Whole-quiz countdown in seconds (exam mode). */
    timeLimitSeconds: z.number().int().positive().optional(),
    /** How many questions each attempt draws from a named pool (default 1). */
    pools: z.record(z.string(), z.number().int().min(1)).default({}),
  })
  .strict();

export type QuizSettings = z.infer<typeof QuizSettingsSchema>;

/**
 * Canonical quiz document. Both `.json` and `.md` inputs compile into this
 * shape (`schemaVersion: "1.0"`).
 */
export const QuizDocumentSchema = z
  .object({
    $schema: z.string().min(1).optional(),
    schemaVersion: z.literal(SCHEMA_VERSION),
    id: z
      .string()
      .regex(QUIZ_ID_PATTERN, "Quiz id must be kebab-case (^[a-z0-9]+(?:-[a-z0-9]+)*$)"),
    slug: z
      .string()
      .regex(QUIZ_ID_PATTERN, "Quiz slug must be kebab-case (^[a-z0-9]+(?:-[a-z0-9]+)*$)")
      .optional(),
    title: z.string().min(1, "Quiz title must not be empty"),
    description: z.string().default(""),
    intro: z.string().min(1).optional(),
    /** Extra stylesheet(s) for this quiz only (paths relative to the quiz file). */
    customCss: StylesheetPathsSchema.optional(),
    category: z.string().min(1).optional(),
    difficulty: z.enum(DIFFICULTIES).optional(),
    tags: z.array(z.string().min(1)).default([]),
    author: z.string().min(1).optional(),
    estimatedMinutes: z.number().int().positive().optional(),
    settings: QuizSettingsSchema.prefault({}),
    questions: z.array(QuestionSchema).min(1, "A quiz must contain at least one question"),
  })
  .strict()
  .superRefine((quiz, ctx) => {
    const seen = new Set<string>();
    quiz.questions.forEach((question, index) => {
      if (seen.has(question.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["questions", index, "id"],
          message: `Duplicate question id "${question.id}"`,
          params: { diagnosticCode: "E_DUPLICATE_QUESTION_ID" },
        });
      }
      seen.add(question.id);
    });

    const pools = new Map<string, number>();
    for (const question of quiz.questions) {
      if (question.pool !== undefined) {
        pools.set(question.pool, (pools.get(question.pool) ?? 0) + 1);
      }
    }
    for (const [pool, size] of pools) {
      const pick = quiz.settings.pools[pool] ?? 1;
      if (pick > size) {
        ctx.addIssue({
          code: "custom",
          path: ["settings", "pools", pool],
          message: `Pool "${pool}" picks ${pick} question(s) but only has ${size}`,
          params: { diagnosticCode: "E_POOL_TOO_SMALL" },
        });
      }
    }
  });

export type QuizDocument = z.infer<typeof QuizDocumentSchema>;

/** The URL slug for a quiz: explicit `slug` when present, otherwise `id`. */
export function resolveQuizSlug(quiz: Pick<QuizDocument, "id" | "slug">): string {
  return quiz.slug ?? quiz.id;
}
