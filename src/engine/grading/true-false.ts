import type { TrueFalseQuestion } from "../../schema";
import {
  gradeResult,
  statusForPoints,
  unansweredResult,
  type GradeResult,
  type TrueFalseAnswer,
} from "./common";

/** Exact match against the boolean answer (display labels do not affect grading). */
export function gradeTrueFalse(
  question: TrueFalseQuestion,
  answer: TrueFalseAnswer | undefined,
): GradeResult {
  const selected = answer?.selectedBoolean ?? null;
  if (selected === null) {
    return unansweredResult(question);
  }
  const points = selected === question.correctAnswer ? question.points : 0;
  return gradeResult(question, statusForPoints(points, question.points), points);
}
