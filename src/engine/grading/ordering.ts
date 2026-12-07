import type { OrderingQuestion } from "../../schema";
import {
  gradeResult,
  statusForPoints,
  unansweredResult,
  type GradeResult,
  type OrderingAnswer,
} from "./common";

/** Canonical solution order (`correctOrder` or the items' authored order). */
export function resolveCorrectOrder(question: OrderingQuestion): string[] {
  return question.correctOrder ?? question.items.map((item) => item.id);
}

/** Scores position-by-position matches with `exact` or `partial` credit. */
export function gradeOrdering(
  question: OrderingQuestion,
  answer: OrderingAnswer | undefined,
): GradeResult {
  const order = answer?.order ?? [];
  if (order.length === 0) {
    return unansweredResult(question);
  }

  const correctOrder = resolveCorrectOrder(question);
  const total = correctOrder.length;
  if (total === 0) {
    return unansweredResult(question);
  }

  const correctPositions: number[] = [];
  for (let index = 0; index < total; index += 1) {
    if (order[index] === correctOrder[index]) {
      correctPositions.push(index);
    }
  }

  const matched = correctPositions.length;
  const points =
    question.scoring === "exact"
      ? matched === total
        ? question.points
        : 0
      : (matched / total) * question.points;
  return gradeResult(question, statusForPoints(points, question.points), points, {
    correctPositions,
  });
}
