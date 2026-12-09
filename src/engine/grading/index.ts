import type { Question } from "../../schema";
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

/** Grades any question type, treating mismatched or missing answers as unanswered. */
export function gradeQuestion(question: Question, answer: Answer | undefined): GradeResult {
  switch (question.type) {
    case "single-choice":
      return gradeSingleChoice(question, answer?.type === "single-choice" ? answer : undefined);
    case "multi-select":
      return gradeMultiSelect(question, answer?.type === "multi-select" ? answer : undefined);
    case "true-false":
      return gradeTrueFalse(question, answer?.type === "true-false" ? answer : undefined);
    case "short-answer":
      return gradeShortAnswer(question, answer?.type === "short-answer" ? answer : undefined);
    case "long-answer":
      return gradeLongAnswer(question, answer?.type === "long-answer" ? answer : undefined);
    case "ordering":
      return gradeOrdering(question, answer?.type === "ordering" ? answer : undefined);
    case "matching":
      return gradeMatching(question, answer?.type === "matching" ? answer : undefined);
    case "terminal-output":
      return gradeTerminalOutput(question, answer?.type === "terminal-output" ? answer : undefined);
    case "cloze":
      return gradeCloze(question, answer?.type === "cloze" ? answer : undefined);
  }
}
