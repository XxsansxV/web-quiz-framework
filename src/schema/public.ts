/**
 * Public entry point: `web-quiz-framework/schema`.
 *
 * TypeScript types for quizzes and site config, the value lists behind them,
 * and validation functions. The Zod schemas themselves stay internal (see
 * `index.ts`, the barrel the rest of `src/` imports), so a Zod major upgrade
 * is not a breaking change of this package. Editors get autocomplete from
 * the shipped JSON Schemas (`schemas/quiz.schema.json`, `schemas/config.schema.json`).
 */
export { COLOR_SCHEMES, FONT_ROLES, parseSiteConfig, THEME_NAMES } from "./config";
export type {
  ColorScheme,
  FontConfig,
  FontFileConfig,
  FontRole,
  SiteConfig,
  SiteConfigInput,
  ThemeName,
} from "./config";

export type {
  AnswerKey,
  CompiledBaseQuestion,
  CompiledClozeBlank,
  CompiledClozeQuestion,
  CompiledKeyword,
  CompiledLongAnswerQuestion,
  CompiledMatchingQuestion,
  CompiledMultiSelectQuestion,
  CompiledOption,
  CompiledOrderingQuestion,
  CompiledPair,
  CompiledQuestion,
  CompiledQuiz,
  CompiledRubricCriterion,
  CompiledShortAnswerQuestion,
  CompiledSingleChoiceQuestion,
  CompiledTerminalOutputQuestion,
  CompiledTrueFalseQuestion,
  PublicClozeQuestion,
  PublicMatchingPair,
  PublicMatchingQuestion,
  PublicQuestion,
  PublicQuiz,
  QuestionKey,
} from "./compiled";

export { QUESTION_TYPES } from "./questions";
export type {
  BaseQuestion,
  ClozeBlank,
  ClozeQuestion,
  Keyword,
  LongAnswerQuestion,
  MatchingQuestion,
  MultiSelectQuestion,
  OrderingQuestion,
  Question,
  QuestionType,
  RubricCriterion,
  ShortAnswerQuestion,
  SingleChoiceQuestion,
  TerminalOutputQuestion,
  TrueFalseQuestion,
} from "./questions";

export {
  DIFFICULTIES,
  FEEDBACK_MODES,
  INTEGRITY_FOCUS_ACTIONS,
  LAYOUTS,
  resolveQuizSlug,
  SCHEMA_VERSION,
} from "./quiz";
export type {
  Difficulty,
  FeedbackMode,
  IntegrityFocusAction,
  IntegritySettings,
  PasswordSettings,
  QuizDocument,
  QuizLayout,
  QuizSettings,
} from "./quiz";

export { validateQuiz } from "./validate";
export type { CatalogFilter, QuizFilters } from "./filters";
export type { QuizIssue, QuizValidationResult } from "./validate";
