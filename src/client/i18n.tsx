import type { ComponentChildren, JSX } from "preact";
import { createContext } from "preact";
import { useContext } from "preact/hooks";

/**
 * Every framework UI string. Authors can override any key through
 * `quiz.config.json` (`messages`), while question content stays free-form.
 */
export const EN_MESSAGES = {
  "common.exit": "Exit",
  "common.exitQuiz": "Exit quiz",
  "common.settings": "Settings",
  "common.points": "{points} pts",
  "common.matching": "Matching",
  "settings.appearance": "Appearance",
  "settings.auto": "Auto",
  "settings.light": "Light",
  "settings.dark": "Dark",
  "settings.autoDescription": "Follow your browser or system preference (currently {scheme}).",
  "settings.feedback": "Feedback",
  "settings.immediate": "Immediate",
  "settings.immediateDescription": "Check each answer as you go and see feedback right away.",
  "settings.deferred": "Deferred",
  "settings.deferredDescription":
    "Answer everything first; all questions are graded when you submit.",
  "settings.print": "Print / handout",
  "settings.close": "Close",
  "settings.data": "Saved data",
  "settings.dataDescription": "Progress, history, and study data are stored in this browser.",
  "settings.clearQuizData": "Clear this quiz's data",
  "settings.clearAllData": "Clear all local data",
  "settings.clearConfirm": "This removes saved progress from this browser. Continue?",

  "flashcards.start": "Study with flashcards",
  "flashcards.progress": "Card {current} of {total}",
  "flashcards.exit": "Exit study",
  "flashcards.showAnswer": "Show answer",
  "flashcards.rate": "Rate this card",
  "flashcards.rating.again": "Again",
  "flashcards.rating.hard": "Hard",
  "flashcards.rating.good": "Good",
  "flashcards.rating.easy": "Easy",
  "flashcards.empty": "All cards reviewed for now.",
  "flashcards.studyAll": "Study all cards",
  "flashcards.restart": "Start over",

  "intro.start": "Start test",
  "intro.resume": "Resume test",
  "intro.startOver": "Start over",
  "intro.minutes": "~{minutes} min",
  "intro.questionCount.one": "{count} question",
  "intro.questionCount.other": "{count} questions",

  "quiz.question": "Question {number}",
  "quiz.previous": "Previous",
  "quiz.next": "Next question",
  "quiz.check": "Check answer",
  "quiz.finish": "Finish & view results",
  "quiz.submit": "Submit quiz",
  "quiz.answered": "{answered} of {total} answered",
  "quiz.navigator": "Question navigator",
  "quiz.progress": "Quiz progress",
  "quiz.timeRemaining": "Time remaining",
  "quiz.state.unanswered": "unanswered",
  "quiz.state.answered": "answered",
  "quiz.state.correct": "correct",
  "quiz.state.partial": "partial credit",
  "quiz.state.incorrect": "incorrect",
  "quiz.state.needs-self-review": "needs self review",

  "feedback.correct": "Correct",
  "feedback.partial": "Partial credit",
  "feedback.incorrect": "Incorrect",
  "feedback.unanswered": "Unanswered",
  "feedback.needs-self-review": "Self-review needed",
  "feedback.score": "{points} / {max} pts",

  "hint.show": "Show hint",
  "hint.hide": "Hide hint",

  "question.selectAll": "Select all that apply.",
  "question.yourAnswer": "Your answer",
  "question.yourResponse": "Your response",
  "question.typeAnswer": "Type your answer",
  "question.writeResponse": "Write your response",
  "question.caseSensitive": "Answers are case-sensitive.",
  "question.acceptedAnswers": "Accepted answers",
  "question.regexMatch": "Matching {pattern} {caseNote}",
  "question.regexPrefix": "Matching",
  "question.regexCaseInsensitive": "(case-insensitive)",
  "question.revealSelfAssessment": "Reveal sample answer & rubric",
  "question.sampleAnswer": "Sample answer",
  "question.rubric": "Self-assessment rubric",
  "question.selfAssessment": "Self-assessment",
  "question.rating.met": "Met expectations",
  "question.rating.partially-met": "Partially met",
  "question.rating.not-met": "Not met",
  "question.confirmSelfAssessment": "Confirm self-assessment",
  "question.wordCount.one": "{count} word",
  "question.wordCount.other": "{count} words",
  "question.minWords": " (min {min})",
  "question.maxWords": " (max {max})",
  "question.orderingInstruction":
    "Use ↑/↓ to focus items and ←/→ to reorder them, or drag with the handle.",
  "question.moveUp": 'Move "{item}" up to position {position}',
  "question.moveDown": 'Move "{item}" down to position {position}',
  "question.dragHandle": "Drag to reorder",
  "question.matchingInstruction": "Select an item on the left, then choose its match on the right.",
  "question.itemsToMatch": "Items to match",
  "question.availableMatches": "Available matches",
  "question.notMatched": "Not matched",
  "question.clearMatch": "Clear match for item {number}",
  "question.matchAssigned": "Match {number}: {text}",
  "question.matchProgress": "Item {current} of {total}",
  "question.matchPrevious": "Previous item",
  "question.matchNext": "Next item",
  "question.rubricPoints": "+{points} pts",
  "question.fillBlanks": "Fill in the blanks",
  "question.blank": "Blank {number}: {name}",
  "question.commandLabel": "{shell} command",

  "results.title": "Results",
  "results.passed": "Passed",
  "results.notPassed": "Not passed",
  "results.retry": "Retry quiz",
  "results.review": "Review",
  "results.yourAnswer": "Your answer",
  "results.correctAnswer": "Correct answer",
  "results.notProvided": "Not provided.",
  "results.noAnswer": "No answer.",
  "results.selfAssessment": "Self-assessment: {value}",
  "results.criteriaChecked": "{count} rubric criteria checked",
  "results.notMatched": "Not matched",
  "results.byTag": "Performance by tag",
  "results.tagScore": "{earned} / {max} ({percentage}%)",
  "results.share": "Copy share link",
  "results.shareCopied": "Link copied",
  "results.shareFailed": "Could not copy link",
  "results.history": "Attempt history",
  "results.attempt": "Attempt {number}",
  "results.exportJson": "Export JSON",
  "results.exportCsv": "Export CSV",
  "results.reviewMissed": "Review missed only",

  "shared.title": "Shared result",
  "shared.note":
    "Shared from another attempt and not verified: anyone with a link can create one. Answers are not included.",
  "shared.takeQuiz": "Take this quiz",

  "catalog.search": "Search",
  "catalog.searchPlaceholder": "Search by title, description, or tag",
  "catalog.filters": "Filters",
  "catalog.category": "Category",
  "catalog.difficulty": "Difficulty",
  "catalog.tag": "Tag",
  "catalog.allCategories": "All categories",
  "catalog.allDifficulties": "All difficulties",
  "catalog.allTags": "All tags",
  "catalog.clearAll": "Clear all",
  "catalog.clearFilters": "Clear filters",
  "catalog.removeFilter": "Remove filter: {label}",
  "catalog.filter.category": "Category: {value}",
  "catalog.filter.difficulty": "Difficulty: {value}",
  "catalog.filter.tag": "Tag: {value}",
  "catalog.count.one": "{count} quiz",
  "catalog.count.other": "{count} quizzes",
  "catalog.empty": "No quizzes match your filters.",
  "catalog.notStarted": "Not started",
  "catalog.best": "Best {percentage}%",
  "catalog.inProgress": "In progress · {answered}/{total}",
  "catalog.missed": "{count} to review",
  "catalog.start": "Start quiz",
  "catalog.resume": "Resume quiz",
  "catalog.reviewRetry": "Review / retry",
  "catalog.question.one": "{count} question",
  "catalog.question.other": "{count} questions",
  "catalog.minutes": "~{minutes} min",
  "catalog.quizzes": "Quizzes",
  "catalog.viewSource": "View source ({format})",

  "selfReview.title": "Self-assessment review",
  "selfReview.description":
    "Review your written answers against the sample answers and confirm your score before the final results are calculated.",
  "selfReview.finalize": "Finalize score",

  "code.copy": "Copy",
  "code.copied": "Copied",
  "code.copyFailed": "Copy failed",
  "code.copyCode": "Copy code",

  "noscript.quiz": "This quiz requires JavaScript. Please enable it to continue.",
  "noscript.catalog": "Enable JavaScript to search and filter quizzes.",
} as const;

export type MessageKey = keyof typeof EN_MESSAGES;
export type Messages = Record<MessageKey, string>;
export type Translate = (key: MessageKey, values?: Record<string, string | number>) => string;

/** Shape embedded in each page as `wqf-ui-data`. */
export interface UiMessagesConfig {
  locale?: string;
  messages?: Record<string, string>;
  /** The site's base path, used to scope `localStorage` keys. */
  storageNamespace?: string;
}

export const MessagesContext = createContext<Messages>({ ...EN_MESSAGES });

/** Applies known overrides on top of the English defaults. */
export function createMessages(overrides?: Record<string, string>): Messages {
  const messages: Messages = { ...EN_MESSAGES };
  if (overrides !== undefined) {
    for (const key of Object.keys(EN_MESSAGES) as MessageKey[]) {
      const value = overrides[key];
      if (value !== undefined) {
        messages[key] = value;
      }
    }
  }
  return messages;
}

/** Substitutes `{placeholder}` tokens. */
export function formatMessage(
  template: string,
  values: Record<string, string | number> = {},
): string {
  return template.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
    key in values ? String(values[key]) : placeholder,
  );
}

/** Translation function for the current message catalogue. */
export function useTranslate(): Translate {
  const messages = useContext(MessagesContext);
  return (key, values) => formatMessage(messages[key], values);
}

export interface MessagesProviderProps {
  messages: Messages;
  children: ComponentChildren;
}

export function MessagesProvider({ messages, children }: MessagesProviderProps): JSX.Element {
  return <MessagesContext.Provider value={messages}>{children}</MessagesContext.Provider>;
}
