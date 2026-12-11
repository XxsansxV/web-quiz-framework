import type { Keyword, QuestionType } from "./questions";
import type { Difficulty, QuizSettings } from "./quiz";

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
  intro?: string;
  category?: string;
  difficulty?: Difficulty;
  tags: string[];
  author?: string;
  estimatedMinutes?: number;
  settings: QuizSettings;
  questions: CompiledQuestion[];
}
