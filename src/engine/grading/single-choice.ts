import type { SingleChoiceQuestion } from "../../schema";
import {
  gradeResult,
  statusForPoints,
  unansweredResult,
  type GradeResult,
  type SingleChoiceAnswer,
} from "./common";

/** Exact match against the single correct option id. */
export function gradeSingleChoice(
  question: SingleChoiceQuestion,
  answer: SingleChoiceAnswer | undefined,
): GradeResult {
  const selected = answer?.selectedOptionId ?? null;
  if (selected === null) {
    return unansweredResult(question);
  }
  const points = selected === question.correctOptionId ? question.points : 0;
  return gradeResult(question, statusForPoints(points, question.points), points);
}
