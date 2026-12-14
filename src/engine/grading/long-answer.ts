import type { Keyword, LongAnswerQuestion } from "../../schema";
import {
  gradeResult,
  statusForPoints,
  unansweredResult,
  type GradeDetails,
  type GradeResult,
  type LongAnswerAnswer,
} from "./common";

/** Counts whitespace-separated words (0 for blank text). */
export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === "" ? 0 : trimmed.split(/\s+/u).length;
}

type WordBounds = Pick<LongAnswerQuestion, "minWords" | "maxWords">;

function withinWordBounds(question: WordBounds, wordCount: number): boolean {
  if (question.minWords !== undefined && wordCount < question.minWords) {
    return false;
  }
  if (question.maxWords !== undefined && wordCount > question.maxWords) {
    return false;
  }
  return true;
}

/** Whole-word/phrase pattern for a keyword term. */
function keywordPattern(term: string, caseSensitive: boolean): RegExp {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const startsWithWord = /^[\p{L}\p{N}_]/u.test(term);
  const endsWithWord = /[\p{L}\p{N}_]$/u.test(term);
  const prefix = startsWithWord ? "(?<![\\p{L}\\p{N}_])" : "";
  const suffix = endsWithWord ? "(?![\\p{L}\\p{N}_])" : "";
  return new RegExp(`${prefix}${escaped}${suffix}`, caseSensitive ? "u" : "iu");
}

interface KeywordMatchSummary {
  matched: string[];
  missed: string[];
  matchedWeight: number;
  totalWeight: number;
}

function matchKeywords(keywords: readonly Keyword[], text: string): KeywordMatchSummary {
  const summary: KeywordMatchSummary = {
    matched: [],
    missed: [],
    matchedWeight: 0,
    totalWeight: 0,
  };
  for (const keyword of keywords) {
    summary.totalWeight += keyword.weight;
    if (keywordPattern(keyword.term, keyword.caseSensitive).test(text)) {
      summary.matched.push(keyword.term);
      summary.matchedWeight += keyword.weight;
    } else {
      summary.missed.push(keyword.term);
    }
  }
  return summary;
}

/**
 * Whether a written response waits for the learner's self-assessment. Uses
 * only data a learner already sees, so it works without the answer key.
 */
export function needsSelfReview(
  question: { type: string; gradingMode?: string } & WordBounds,
  answer: LongAnswerAnswer | undefined,
): boolean {
  if (question.type !== "long-answer" || question.gradingMode !== "self-assessment") {
    return false;
  }
  const text = typeof answer?.text === "string" ? answer.text : "";
  return (
    text.trim() !== "" &&
    withinWordBounds(question, countWords(text)) &&
    answer?.selfAssessment === undefined
  );
}

/**
 * Grades a written response. Keyword mode scores weighted matches; self-assessment
 * mode requires the learner's rubric checklist or three-tier rating.
 */
export function gradeLongAnswer(
  question: LongAnswerQuestion,
  answer: LongAnswerAnswer | undefined,
): GradeResult {
  const text = typeof answer?.text === "string" ? answer.text : "";
  if (text.trim() === "") {
    return unansweredResult(question);
  }

  const wordCount = countWords(text);
  const wordCountValid = withinWordBounds(question, wordCount);
  if (!wordCountValid) {
    return gradeResult(question, "incorrect", 0, { wordCount, wordCountValid: false });
  }

  if (question.gradingMode === "keyword") {
    const summary = matchKeywords(question.keywords ?? [], text);
    const ratio = summary.totalWeight > 0 ? summary.matchedWeight / summary.totalWeight : 0;
    const points = ratio * question.points;
    const details: GradeDetails = {
      wordCount,
      wordCountValid: true,
      matchedKeywordTerms: summary.matched,
      missedKeywordTerms: summary.missed,
    };
    return gradeResult(question, statusForPoints(points, question.points), points, details);
  }

  const assessment = answer?.selfAssessment;
  if (assessment === undefined) {
    return gradeResult(question, "needs-self-review", 0, { wordCount, wordCountValid: true });
  }

  let points: number;
  if (question.rubric !== undefined) {
    if (assessment.kind !== "rubric") {
      return gradeResult(question, "needs-self-review", 0, { wordCount, wordCountValid: true });
    }
    const checked = new Set(assessment.checkedCriterionIds);
    points = Math.min(
      question.points,
      question.rubric
        .filter((criterion) => checked.has(criterion.id))
        .reduce((sum, criterion) => sum + criterion.points, 0),
    );
  } else {
    if (assessment.kind !== "rating") {
      return gradeResult(question, "needs-self-review", 0, { wordCount, wordCountValid: true });
    }
    points =
      assessment.rating === "met"
        ? question.points
        : assessment.rating === "partially-met"
          ? question.points * 0.5
          : 0;
  }

  return gradeResult(question, statusForPoints(points, question.points), points, {
    wordCount,
    wordCountValid: true,
  });
}
