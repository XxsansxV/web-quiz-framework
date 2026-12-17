import { MAX_REGEX_INPUT_LENGTH } from "../../schema/constants";
import type { ShortAnswerQuestion } from "../../schema";
import {
  gradeResult,
  statusForPoints,
  unansweredResult,
  type GradeDetails,
  type GradeResult,
  type ShortAnswerAnswer,
} from "./common";

export interface ShortAnswerNormalizationOptions {
  caseSensitive: boolean;
  trimWhitespace: boolean;
  normalizeWhitespace: boolean;
}

/** Applies the configured trim/whitespace/case normalization. */
export function normalizeShortAnswer(
  value: string,
  options: ShortAnswerNormalizationOptions,
): string {
  let text = value;
  if (options.trimWhitespace) {
    text = text.trim();
  }
  if (options.normalizeWhitespace) {
    text = text.replace(/\s+/gu, " ");
  }
  if (!options.caseSensitive) {
    text = text.toLowerCase();
  }
  return text;
}

/** Matches a normalized answer against accepted strings or the configured regex. */
export function gradeShortAnswer(
  question: ShortAnswerQuestion,
  answer: ShortAnswerAnswer | undefined,
): GradeResult {
  const raw = typeof answer?.text === "string" ? answer.text : "";
  if (raw.trim() === "") {
    return unansweredResult(question);
  }

  const normalized = normalizeShortAnswer(raw, question);
  const accepted = question.acceptedAnswers.some(
    (candidate) => normalizeShortAnswer(candidate, question) === normalized,
  );

  let matchedBy: GradeDetails["matchedBy"];
  if (accepted) {
    matchedBy = "accepted-answer";
  } else if (question.regexPattern !== undefined && normalized.length <= MAX_REGEX_INPUT_LENGTH) {
    try {
      const pattern = new RegExp(question.regexPattern, question.caseSensitive ? "" : "i");
      if (pattern.test(normalized)) {
        matchedBy = "regex";
      }
    } catch {
      // The schema rejects invalid regexes; treat a stray invalid pattern as no match.
    }
  }

  const points = matchedBy === undefined ? 0 : question.points;
  return gradeResult(
    question,
    statusForPoints(points, question.points),
    points,
    matchedBy === undefined ? undefined : { matchedBy },
  );
}
