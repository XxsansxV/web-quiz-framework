import type { Keyword, QuestionType } from "./questions";
import type { Difficulty, QuizDocument, QuizSettings } from "./quiz";

/** Types for the compiled client payload (`CompiledQuiz`). */

export interface CompiledOption {
  id: string;
  /** Sanitized HTML compiled from Markdown. */
  text: string;
}

export interface CompiledPair {
  id: string;
  left: string;
  right: string;
}

export interface CompiledRubricCriterion {
  id: string;
  criterion: string;
  points: number;
}

export type CompiledKeyword = Keyword;

export interface CompiledBaseQuestion {
  id: string;
  type: QuestionType;
  title?: string;
  /** Sanitized HTML compiled from Markdown. */
  prompt: string;
  points: number;
  hint?: string;
  explanation?: string;
  tags: string[];
  pool?: string;
}

export interface CompiledSingleChoiceQuestion extends CompiledBaseQuestion {
  type: "single-choice";
  options: CompiledOption[];
  correctOptionId: string;
}

export interface CompiledMultiSelectQuestion extends CompiledBaseQuestion {
  type: "multi-select";
  options: CompiledOption[];
  correctOptionIds: string[];
  scoring: "exact" | "partial";
}

export interface CompiledTrueFalseQuestion extends CompiledBaseQuestion {
  type: "true-false";
  correctAnswer: boolean;
  labels: { true: string; false: string };
}

export interface CompiledShortAnswerQuestion extends CompiledBaseQuestion {
  type: "short-answer";
  acceptedAnswers: string[];
  regexPattern?: string;
  caseSensitive: boolean;
  trimWhitespace: boolean;
  normalizeWhitespace: boolean;
  placeholder?: string;
}

export interface CompiledLongAnswerQuestion extends CompiledBaseQuestion {
  type: "long-answer";
  gradingMode: "self-assessment" | "keyword";
  sampleAnswer?: string;
  rubric?: CompiledRubricCriterion[];
  keywords?: CompiledKeyword[];
  minWords?: number;
  maxWords?: number;
  placeholder?: string;
}

export interface CompiledOrderingQuestion extends CompiledBaseQuestion {
  type: "ordering";
  items: CompiledOption[];
  correctOrder?: string[];
  scoring: "exact" | "partial";
}

export interface CompiledMatchingQuestion extends CompiledBaseQuestion {
  type: "matching";
  pairs: CompiledPair[];
  distractors: string[];
  scoring: "exact" | "partial";
}

export interface CompiledTerminalOutputQuestion extends CompiledBaseQuestion {
  type: "terminal-output";
  shell: string;
  command: string;
  options: CompiledOption[];
  correctOptionId: string;
}

export interface CompiledClozeBlank {
  id: string;
  acceptedAnswers: string[];
  caseSensitive: boolean;
  placeholder?: string;
}

export interface CompiledClozeQuestion extends CompiledBaseQuestion {
  type: "cloze";
  /**
   * `prompt` is compiled as one Markdown document; each `{{id}}` marker outside
   * code and math becomes `<span class="wqf-cloze__blank" data-wqf-blank="id">`,
   * where the client renders the input.
   */
  blanks: CompiledClozeBlank[];
  scoring: "exact" | "partial";
}

export type CompiledQuestion =
  | CompiledSingleChoiceQuestion
  | CompiledMultiSelectQuestion
  | CompiledTrueFalseQuestion
  | CompiledShortAnswerQuestion
  | CompiledLongAnswerQuestion
  | CompiledOrderingQuestion
  | CompiledMatchingQuestion
  | CompiledTerminalOutputQuestion
  | CompiledClozeQuestion;

/** Client payload: the quiz with every rich-text field compiled to safe HTML. */
export interface CompiledQuiz {
  schemaVersion: "1.0";
  id: string;
  slug: string;
  title: string;
  description: string;
  /** Language of the quiz's text (BCP 47), when the quiz sets one. */
  lang?: string;
  /** Catalog image, with a URL resolved relative to the catalog. */
  cover?: QuizDocument["cover"];
  intro?: string;
  category?: string;
  difficulty?: Difficulty;
  tags: string[];
  author?: string;
  estimatedMinutes?: number;
  settings: QuizSettings;
  questions: CompiledQuestion[];
}

/*
 * Public data and answer key (docs/ARCHITECTURE.md, "Public data and answer
 * key"). A `PublicQuiz` holds only what a learner may see before answering;
 * the `AnswerKey` holds everything that grades or reveals an answer. Static
 * pages embed both; a protected build (v2) ships only the public part.
 */

/** Fields moved to the answer key for every question type. */
type KeyField =
  | "explanation"
  | "correctOptionId"
  | "correctOptionIds"
  | "correctAnswer"
  | "acceptedAnswers"
  | "regexPattern"
  | "sampleAnswer"
  | "rubric"
  | "keywords"
  | "correctOrder";

type WithoutKey<T> = T extends unknown ? Omit<T, KeyField> : never;

export interface PublicMatchingPair {
  id: string;
  left: string;
}

export type PublicMatchingQuestion = Omit<
  CompiledMatchingQuestion,
  "pairs" | "distractors" | "explanation"
> & {
  pairs: PublicMatchingPair[];
  /** Every right-hand value (pair answers and distractors) in a scrambled order. */
  choices: string[];
};

export type PublicClozeQuestion = Omit<CompiledClozeQuestion, "blanks" | "explanation"> & {
  blanks: Omit<CompiledClozeBlank, "acceptedAnswers">[];
};

/** A question as a learner sees it before answering. Ordering items are scrambled. */
export type PublicQuestion =
  | WithoutKey<Exclude<CompiledQuestion, CompiledMatchingQuestion | CompiledClozeQuestion>>
  | PublicMatchingQuestion
  | PublicClozeQuestion;

export interface PublicPasswordSettings {
  message?: string;
}

export type PublicQuizSettings = Omit<QuizSettings, "password"> & {
  password?: PublicPasswordSettings;
};

export type PublicQuiz = Omit<CompiledQuiz, "questions" | "settings"> & {
  settings: PublicQuizSettings;
  questions: PublicQuestion[];
};

interface KeyBase {
  explanation?: string;
}

/** The secret part of one question, by type. */
export type QuestionKey =
  | (KeyBase & { type: "single-choice" | "terminal-output"; correctOptionId: string })
  | (KeyBase & { type: "multi-select"; correctOptionIds: string[] })
  | (KeyBase & { type: "true-false"; correctAnswer: boolean })
  | (KeyBase & { type: "short-answer"; acceptedAnswers: string[]; regexPattern?: string })
  | (KeyBase & {
      type: "long-answer";
      sampleAnswer?: string;
      rubric?: CompiledRubricCriterion[];
      keywords?: CompiledKeyword[];
    })
  | (KeyBase & { type: "ordering"; correctOrder: string[] })
  | (KeyBase & { type: "matching"; rights: Record<string, string> })
  | (KeyBase & { type: "cloze"; acceptedAnswers: Record<string, string[]> });

export interface AnswerKey {
  quizSlug: string;
  questions: Record<string, QuestionKey>;
  passwordSecret?: string;
}
