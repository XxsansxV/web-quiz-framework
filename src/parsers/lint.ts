import type { QuizDocument } from "../schema";
import type { Diagnostic } from "./diagnostics";

/**
 * Non-fatal authoring checks run after a quiz parses and validates. They flag
 * valid quizzes that probably don't behave the way the author expects.
 */
export function lintQuiz(quiz: QuizDocument, file?: string): Diagnostic[] {
  const warnings: Diagnostic[] = [];
  quiz.questions.forEach((question, index) => {
    if (question.type !== "short-answer" || question.regexPattern === undefined) {
      return;
    }
    const pattern = question.regexPattern;
    if (!pattern.startsWith("^") || !pattern.endsWith("$")) {
      warnings.push({
        severity: "warning",
        code: "W_UNANCHORED_REGEX",
        message: `regexPattern "${pattern}" matches anywhere in the answer (e.g. "443" also accepts "14435"); wrap it in ^...$ to require a full match`,
        ...(file === undefined ? {} : { file }),
        path: `questions[${index}].regexPattern`,
      });
    }
  });
  return warnings;
}
