import type { Question, QuestionType } from "../../schema";
import { isAnswer } from "./answers";
import type { Answer, GradeResult } from "./common";
import { gradeCloze } from "./cloze";
import { gradeLongAnswer } from "./long-answer";
import { gradeMatching } from "./matching";
import { gradeMultiSelect } from "./multi-select";
import { gradeOrdering } from "./ordering";
import { gradeShortAnswer } from "./short-answer";
import { gradeSingleChoice } from "./single-choice";
import { gradeTerminalOutput } from "./terminal-output";
import { gradeTrueFalse } from "./true-false";

export * from "./common";
export { ANSWER_VALIDATORS, isAnswer } from "./answers";
export { gradeCloze } from "./cloze";
export { gradeLongAnswer } from "./long-answer";
export { gradeMatching } from "./matching";
export { gradeMultiSelect } from "./multi-select";
export { gradeOrdering, resolveCorrectOrder } from "./ordering";
export { gradeShortAnswer, normalizeShortAnswer } from "./short-answer";
export type { ShortAnswerNormalizationOptions } from "./short-answer";
export { gradeSingleChoice } from "./single-choice";
export { gradeTerminalOutput } from "./terminal-output";
export { gradeTrueFalse } from "./true-false";

type QuestionOf<T extends QuestionType> = Extract<Question, { type: T }>;
type AnswerOf<T extends QuestionType> = Extract<Answer, { type: T }>;

/** Grades one question type; the answer is already known to match the type. */
export type QuestionGrader<T extends QuestionType> = (
  question: QuestionOf<T>,
  answer: AnswerOf<T> | undefined,
) => GradeResult;

/**
 * The grader for every question type. Adding a type means adding an entry
 * here; the mapped type makes a missing entry a compile error.
 */
export const QUESTION_GRADERS: { readonly [T in QuestionType]: QuestionGrader<T> } = {
  "single-choice": gradeSingleChoice,
  "multi-select": gradeMultiSelect,
  "true-false": gradeTrueFalse,
  "short-answer": gradeShortAnswer,
  "long-answer": gradeLongAnswer,
  ordering: gradeOrdering,
  matching: gradeMatching,
  "terminal-output": gradeTerminalOutput,
  cloze: gradeCloze,
};

/**
 * Grades any question type. A missing answer, one for another question type,
 * or one whose shape is wrong (from storage, a request, or other code) grades
 * as unanswered instead of throwing.
 */
export function gradeQuestion(question: Question, answer: Answer | undefined): GradeResult {
  const grade = QUESTION_GRADERS[question.type] as (
    question: Question,
    answer: Answer | undefined,
  ) => GradeResult;
  const usable = isAnswer(answer) && answer.type === question.type;
  return grade(question, usable ? answer : undefined);
}
