import type { ClozeQuestion } from "../../schema";
import {
  gradeResult,
  statusForPoints,
  unansweredResult,
  type ClozeAnswer,
  type GradeResult,
} from "./common";
import { normalizeShortAnswer } from "./short-answer";

/** Scores each blank; `exact` needs every blank, `partial` gives proportional credit. */
export function gradeCloze(question: ClozeQuestion, answer: ClozeAnswer | undefined): GradeResult {
  // Answers can come from storage or other code: ignore anything that isn't text.
  const raw: unknown = answer?.responses;
  const responses: Record<string, unknown> =
    typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const text = (value: unknown): string => (typeof value === "string" ? value : "");
  if (!Object.values(responses).some((value) => text(value).trim() !== "")) {
    return unansweredResult(question);
  }

  const correctBlankIds: string[] = [];
  for (const blank of question.blanks) {
    const response = text(responses[blank.id]);
    if (response.trim() === "") {
      continue;
    }
    const normalization = {
      caseSensitive: blank.caseSensitive,
      trimWhitespace: true,
      normalizeWhitespace: true,
    };
    const normalized = normalizeShortAnswer(response, normalization);
    if (
      blank.acceptedAnswers.some(
        (accepted) => normalizeShortAnswer(accepted, normalization) === normalized,
      )
    ) {
      correctBlankIds.push(blank.id);
    }
  }

  const total = question.blanks.length;
  const ratio = total === 0 ? 0 : correctBlankIds.length / total;
  const points =
    question.scoring === "exact"
      ? correctBlankIds.length === total
        ? question.points
        : 0
      : ratio * question.points;
  return gradeResult(question, statusForPoints(points, question.points), points, {
    correctBlankIds,
  });
}
