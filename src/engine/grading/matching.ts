import type { MatchingQuestion } from "../../schema";
import {
  gradeResult,
  statusForPoints,
  unansweredResult,
  type GradeResult,
  type MatchingAnswer,
} from "./common";

/** Scores pairs whose selected right-side value equals the expected one. */
export function gradeMatching(
  question: MatchingQuestion,
  answer: MatchingAnswer | undefined,
): GradeResult {
  const matches = answer?.matches ?? {};
  if (Object.keys(matches).length === 0) {
    return unansweredResult(question);
  }

  const correctPairIds = question.pairs
    .filter((pair) => matches[pair.id] === pair.right)
    .map((pair) => pair.id);
  const total = question.pairs.length;
  const matched = correctPairIds.length;
  const points =
    question.scoring === "exact"
      ? matched === total
        ? question.points
        : 0
      : total === 0
        ? 0
        : (matched / total) * question.points;
  return gradeResult(question, statusForPoints(points, question.points), points, {
    correctPairIds,
  });
}
