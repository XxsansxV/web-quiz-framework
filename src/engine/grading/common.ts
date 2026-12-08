import type { QuestionType } from "../../schema";

/** Learner answer payloads, keyed by question id in the session. */

export interface SingleChoiceAnswer {
  type: "single-choice";
  selectedOptionId: string | null;
}

export interface MultiSelectAnswer {
  type: "multi-select";
  selectedOptionIds: string[];
}

export interface TrueFalseAnswer {
  type: "true-false";
  selectedBoolean: boolean | null;
}

export interface ShortAnswerAnswer {
  type: "short-answer";
  text: string;
}

export type LongAnswerSelfAssessment =
  | { kind: "rubric"; checkedCriterionIds: string[] }
  | { kind: "rating"; rating: "met" | "partially-met" | "not-met" };

export interface LongAnswerAnswer {
  type: "long-answer";
  text: string;
  /** Required to finish grading in self-assessment mode. */
  selfAssessment?: LongAnswerSelfAssessment;
}

export interface OrderingAnswer {
  type: "ordering";
  order: string[];
}

export interface MatchingAnswer {
  type: "matching";
  /** Map of pair id -> chosen right-side value. */
  matches: Record<string, string>;
}

export interface TerminalOutputAnswer {
  type: "terminal-output";
  selectedOptionId: string | null;
}

export interface ClozeAnswer {
  type: "cloze";
  /** Map of blank id -> typed response. */
  responses: Record<string, string>;
}

export type Answer =
  | SingleChoiceAnswer
  | MultiSelectAnswer
  | TrueFalseAnswer
  | ShortAnswerAnswer
  | LongAnswerAnswer
  | OrderingAnswer
  | MatchingAnswer
  | TerminalOutputAnswer
  | ClozeAnswer;

/** Result status shown in feedback and the results breakdown. */
export type GradeStatus = "correct" | "partial" | "incorrect" | "unanswered" | "needs-self-review";

/** Type-specific review data for the client UI. */
export interface GradeDetails {
  missedOptionIds?: string[];
  incorrectOptionIds?: string[];
  matchedBy?: "accepted-answer" | "regex";
  wordCount?: number;
  wordCountValid?: boolean;
  matchedKeywordTerms?: string[];
  missedKeywordTerms?: string[];
  correctPositions?: number[];
  correctPairIds?: string[];
  correctBlankIds?: string[];
}

export interface GradeResult {
  questionId: string;
  type: QuestionType;
  status: GradeStatus;
  points: number;
  maxPoints: number;
  details?: GradeDetails;
}

/** The subset of a question every grader needs. */
export interface GradedQuestion {
  id: string;
  type: QuestionType;
  points: number;
}

/** Rounds fractional scores to 4 decimals so snapshots stay stable. */
export function roundScore(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/** Maps earned points onto a status, tolerating floating-point noise. */
export function statusForPoints(points: number, maxPoints: number): GradeStatus {
  const rounded = roundScore(points);
  if (rounded >= maxPoints) {
    return "correct";
  }
  return rounded > 0 ? "partial" : "incorrect";
}

export function gradeResult(
  question: GradedQuestion,
  status: GradeStatus,
  points: number,
  details?: GradeDetails,
): GradeResult {
  return {
    questionId: question.id,
    type: question.type,
    status,
    points: roundScore(points),
    maxPoints: question.points,
    ...(details === undefined ? {} : { details }),
  };
}

export function unansweredResult(question: GradedQuestion): GradeResult {
  return gradeResult(question, "unanswered", 0);
}
