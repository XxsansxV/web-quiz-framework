import type { TerminalOutputQuestion } from "../../schema";
import {
  gradeResult,
  statusForPoints,
  unansweredResult,
  type GradeResult,
  type TerminalOutputAnswer,
} from "./common";

/** Exact match against the correct command output option. */
export function gradeTerminalOutput(
  question: TerminalOutputQuestion,
  answer: TerminalOutputAnswer | undefined,
): GradeResult {
  const selected = answer?.selectedOptionId ?? null;
  if (selected === null) {
    return unansweredResult(question);
  }
  const points = selected === question.correctOptionId ? question.points : 0;
  return gradeResult(question, statusForPoints(points, question.points), points);
}
