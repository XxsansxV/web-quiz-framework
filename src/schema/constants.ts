/**
 * Plain runtime values of the schema, with no Zod import.
 *
 * `src/engine/` and `src/client/` import runtime values from this file only:
 * anything that reaches `quiz.ts`, `questions.ts`, or `config.ts` pulls every
 * Zod schema into the browser bundle (see tests/client/bundle.test.ts).
 */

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

/** What integrity mode does when the learner leaves the quiz page. */
export const INTEGRITY_FOCUS_ACTIONS = ["log", "warn", "submit"] as const;
export type IntegrityFocusAction = (typeof INTEGRITY_FOCUS_ACTIONS)[number];

/** The graded question types supported in v1. */
export const QUESTION_TYPES = [
  "single-choice",
  "multi-select",
  "true-false",
  "short-answer",
  "long-answer",
  "ordering",
  "matching",
  "terminal-output",
  "cloze",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** Question ids are unique within a quiz. */
export const QUESTION_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

/** The URL slug for a quiz: explicit `slug` when present, otherwise `id`. */
export function resolveQuizSlug(quiz: { id: string; slug?: string | undefined }): string {
  return quiz.slug ?? quiz.id;
}

/** A BCP 47 language tag such as `en`, `ar`, `pt-BR`, or `zh-Hant`. */
export const LANGUAGE_TAG_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/;

/**
 * True for a well-formed BCP 47 tag that starts with a language: it has
 * `LANGUAGE_TAG_PATTERN`'s shape and `Intl` accepts it, which rules out
 * tags such as `en-a`, `de-1`, or `en-US-US` that would make the browser's
 * number and date formatting throw.
 */
export function isLanguageTag(tag: string): boolean {
  if (!LANGUAGE_TAG_PATTERN.test(tag)) {
    return false;
  }
  try {
    Intl.getCanonicalLocales(tag);
    return true;
  } catch {
    return false;
  }
}

/** Languages written right to left (primary subtags). */
const RTL_LANGUAGES = new Set(["ar", "he", "fa", "ur", "ps", "yi", "dv", "ckb", "sd", "ug"]);
/** Scripts written right to left (script subtags, e.g. `pa-Arab`). */
const RTL_SCRIPTS = new Set([
  "arab",
  "hebr",
  "thaa",
  "syrc",
  "nkoo",
  "adlm",
  "rohg",
  "mand",
  "samr",
]);

/**
 * Text direction for a BCP 47 tag: `rtl` for Arabic, Hebrew, Persian, etc.
 * A script subtag decides when present (`az-Arab` is `rtl`, `ug-Cyrl` is `ltr`).
 */
export function languageDirection(tag: string): "ltr" | "rtl" {
  const [language = "", ...rest] = tag.toLowerCase().split(/[-_]/);
  const script = rest.find((subtag) => /^[a-z]{4}$/.test(subtag));
  if (script !== undefined) {
    return RTL_SCRIPTS.has(script) ? "rtl" : "ltr";
  }
  return RTL_LANGUAGES.has(language) ? "rtl" : "ltr";
}

/**
 * Longest learner answer a short-answer `regexPattern` is tested against. Longer
 * answers do not match: it bounds the work of a backtracking regex.
 */
export const MAX_REGEX_INPUT_LENGTH = 500;
