import { z } from "zod";
import { COLOR_SCHEMES, HEX_COLOR_PATTERN, StylesheetPathsSchema, THEME_NAMES } from "./config";
import { QuizFiltersSchema } from "./filters";
import {
  DIFFICULTIES,
  FEEDBACK_MODES,
  INTEGRITY_FOCUS_ACTIONS,
  isLanguageTag,
  LANGUAGE_TAG_PATTERN,
  LAYOUTS,
  QUIZ_ID_PATTERN,
  SCHEMA_VERSION,
} from "./constants";
import { QuestionSchema } from "./questions";

const QUIZ_LANG_MESSAGE = 'Quiz lang must be a language tag such as "en", "ar", or "pt-BR"';

export {
  DIFFICULTIES,
  FEEDBACK_MODES,
  INTEGRITY_FOCUS_ACTIONS,
  LAYOUTS,
  QUIZ_ID_PATTERN,
  resolveQuizSlug,
  SCHEMA_VERSION,
} from "./constants";
export type { Difficulty, FeedbackMode, IntegrityFocusAction, QuizLayout } from "./constants";

/**
 * Integrity mode (`settings.integrity`): records leaving the page, leaving
 * full screen, and copying, as a deterrent. It is not security: a static page
 * contains its answers (docs/GUIDE.md, "Integrity mode").
 */
export const IntegritySettingsSchema = z
  .object({
    /** On leaving the page: only record it, warn, or warn and submit at the limit. */
    focusLoss: z.enum(INTEGRITY_FOCUS_ACTIONS).default("warn"),
    /** With `focusLoss: "submit"`, the leave that ends the attempt. */
    maxFocusLoss: z.number().int().min(1).default(3),
    /** Ask for full screen when the quiz starts; leaving it counts as leaving the page. */
    fullscreen: z.boolean().default(false),
    /** Stop copying question text. Pasting is never blocked (assistive tools paste). */
    blockCopy: z.boolean().default(false),
  })
  .strict();

export type IntegritySettings = z.infer<typeof IntegritySettingsSchema>;

export const PasswordSettingsSchema = z
  .object({
    secret: z.string().trim().min(1),
    message: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export type PasswordSettings = z.infer<typeof PasswordSettingsSchema>;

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
    /** Optional per-quiz 6-digit hex seed color (`#RRGGBB`) for Material Design 3 tokens. */
    themeSeed: z
      .string()
      .regex(HEX_COLOR_PATTERN, "themeSeed must be a 6-digit hex color like #6750A4")
      .optional(),
    /** Overrides the site color scheme for this quiz. */
    colorScheme: z.enum(COLOR_SCHEMES).optional(),
    /** Whole-quiz countdown in seconds (exam mode). */
    timeLimitSeconds: z.number().int().positive().optional(),
    /** How many questions each attempt draws from a named pool (default 1). */
    pools: z.record(z.string(), z.number().int().min(1)).default({}),
    /** Opt-in integrity mode; off when omitted. */
    integrity: IntegritySettingsSchema.optional(),
    password: PasswordSettingsSchema.optional(),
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
    /**
     * Language of the quiz's text (BCP 47, e.g. `ar`) when it differs from the
     * site's `locale`. Sets `lang` and the text direction on the quiz's own text.
     */
    lang: z
      .string()
      .regex(LANGUAGE_TAG_PATTERN, { message: QUIZ_LANG_MESSAGE, abort: true })
      .refine(isLanguageTag, QUIZ_LANG_MESSAGE)
      .optional(),
    cover: z
      .object({ src: z.string().trim().min(1), alt: z.string() })
      .strict()
      .optional(),
    intro: z.string().min(1).optional(),
    /** Extra stylesheet(s) for this quiz only (paths relative to the quiz file). */
    customCss: StylesheetPathsSchema.optional(),
    /** Local PNG/JPG/WebP path relative to quiz file, must be inside quizzesDir (enforced by generator, not Zod), falls back to the site's socialImage, and needs `siteUrl` to emit og: tags. */
    socialImage: z.string().trim().min(1).optional(),
    category: z.string().min(1).optional(),
    difficulty: z.enum(DIFFICULTIES).optional(),
    tags: z.array(z.string().min(1)).default([]),
    /** Values for the site's custom catalog filters (`catalogFilters`), e.g. `{ grade: "7" }`. */
    filters: QuizFiltersSchema.optional(),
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
    // A pick for a pool no question belongs to is a typo (`Easy` for `easy`).
    for (const pool of Object.keys(quiz.settings.pools)) {
      if (!pools.has(pool)) {
        const known = [...pools.keys()].map((name) => `"${name}"`).join(", ");
        ctx.addIssue({
          code: "custom",
          path: ["settings", "pools", pool],
          message:
            pools.size === 0
              ? `Pool "${pool}" has no questions: no question sets pool`
              : `Pool "${pool}" has no questions (pools in this quiz: ${known})`,
          params: { diagnosticCode: "E_POOL_UNKNOWN" },
        });
      }
    }
  });

export type QuizDocument = z.infer<typeof QuizDocumentSchema>;
