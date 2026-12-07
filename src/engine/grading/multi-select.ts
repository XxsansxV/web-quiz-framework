import type { MultiSelectQuestion } from "../../schema";
import {
  gradeResult,
  statusForPoints,
  unansweredResult,
  type GradeDetails,
  type GradeResult,
  type MultiSelectAnswer,
} from "./common";

/**
 * `exact`: full points iff the selected set equals the correct set.
 * `partial`: `max(0, (|S ∩ C| - |S \ C|) / |C|) * points`.
 */
export function gradeMultiSelect(
  question: MultiSelectQuestion,
  answer: MultiSelectAnswer | undefined,
): GradeResult {
  const selected = new Set(answer?.selectedOptionIds ?? []);
  if (selected.size === 0) {
    return unansweredResult(question);
  }

  const correct = new Set(question.correctOptionIds);
  const hits = [...selected].filter((id) => correct.has(id)).length;
  const wrong = selected.size - hits;

  let points = 0;
  if (correct.size > 0) {
    if (question.scoring === "exact") {
      points = hits === correct.size && wrong === 0 ? question.points : 0;
    } else {
      const ratio = Math.max(0, Math.min(1, (hits - wrong) / correct.size));
      points = ratio * question.points;
    }
  }

  const details: GradeDetails = {
    missedOptionIds: [...correct].filter((id) => !selected.has(id)),
    incorrectOptionIds: [...selected].filter((id) => !correct.has(id)),
  };
  return gradeResult(question, statusForPoints(points, question.points), points, details);
}
