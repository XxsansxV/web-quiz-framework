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
  "common.back": "Back",
  "common.close": "Close",
  "common.skipToContent": "Skip to content",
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
  "settings.backup": "Back up progress",
  "settings.restore": "Restore from backup",
  "settings.restoreConfirm":
    "Restoring replaces saved progress for the quizzes in this backup. Continue?",
  "settings.restoreDone": "Restored {count} saved items. Reloading…",
  "settings.restoreError.too-large": "That file is too large to be a progress backup.",
  "settings.restoreError.not-json": "That file isn't a progress backup (it isn't JSON).",
  "settings.restoreError.not-backup": "That file isn't a progress backup from this site.",
  "settings.restoreError.unsupported-version": "That backup comes from a newer version.",
  "settings.restoreError.empty": "That backup contains no saved progress.",

  "flashcards.start": "Study with flashcards",
  "flashcards.progress": "Card {current} of {total}",
  "flashcards.title": "Flashcards",
  "flashcards.exit": "Back",
  "flashcards.showAnswer": "Show answer",
  "flashcards.rate": "Rate this card",
  "flashcards.rating.again": "Again",
  "flashcards.rating.hard": "Hard",
  "flashcards.rating.good": "Good",
  "flashcards.rating.easy": "Easy",
  "flashcards.nextReview": "next review in {interval}",
  "flashcards.keyHint": "Keys 1–4 rate the card.",
  "shortcuts.title": "Keyboard shortcuts",
  "shortcuts.closeDialog": "Close keyboard shortcuts",
  "shortcuts.keys": "Keys",
  "shortcuts.action": "Action",
  "shortcuts.primary": "Main action: start, check the answer, next question, finish",
  "shortcuts.previous": "Previous question",
  "shortcuts.previousInText": "Previous question from a text box",
  "shortcuts.choose": "Choose an option by its number",
  "shortcuts.move": "Move between options, cards, or blanks",
  "shortcuts.reorder": "Move the focused item up or down (ordering)",
  "shortcuts.reveal": "Show the answer (flashcards)",
  "shortcuts.rate": "Rate the card (flashcards)",
  "shortcuts.help": "Show keyboard shortcuts",
  "shortcuts.close": "Close a dialog",
  "shortcuts.hint": "Press {key} for keyboard shortcuts.",
  "keys.ctrl": "Ctrl",
  "keys.shift": "Shift",
  "keys.alt": "Alt",
  "keys.enter": "Enter",
  "keys.space": "Space",
  "keys.escape": "Esc",
  "flashcards.interval.minutes": "{count} min",
  "flashcards.interval.hours": "{count} h",
  "flashcards.interval.days": "{count} d",
  "flashcards.empty": "All cards reviewed for now.",
  "flashcards.studyAll": "Study all cards",
  "flashcards.restart": "Start over",

  "intro.start": "Start quiz",
  "intro.resume": "Resume quiz",
  "intro.startOver": "Start over",
  "intro.minutes": "~{minutes} min",
  "intro.questionCount.one": "{count} question",
  "intro.questionCount.other": "{count} questions",

  "quiz.question": "Question {number}",
  "quiz.previous": "Previous",
  "quiz.next": "Next question",
  "quiz.check": "Check answer",
  "quiz.finish": "Finish quiz",
  "quiz.checkHelp": "Answer the question to check it.",
  "quiz.questions": "Questions",
  "quiz.position": "Question {current} of {total}",
  "quiz.pagination": "Question navigation",
  "quiz.timeLeft": "Time left",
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

  "password.title": "This quiz is locked",
  "password.label": "Password",
  "password.message": "Enter the password to open this quiz.",
  "password.incorrect": "That password is wrong, try again.",
  "password.submit": "Unlock",
  "password.cancel": "Cancel",

  "confirm.title": "Finish the quiz?",
  "confirm.unanswered.one": "1 question is unanswered:",
  "confirm.unanswered.other": "{count} questions are unanswered:",
  "confirm.unchecked.one": "1 answer hasn't been checked yet. It will be graded when you finish.",
  "confirm.unchecked.other":
    "{count} answers haven't been checked yet. They will be graded when you finish.",
  "confirm.goTo": "Question {number}",
  "confirm.keepAnswering": "Keep answering",
  "confirm.finish": "Finish anyway",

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
  "question.revealHelp": "Write a response first.",
  "question.confirmHelpRating": "Choose a rating first.",
  "question.confirmHelpRubric": "Tick the criteria you met, or choose “None of these”.",
  "question.rubricNone": "None of these",
  "question.wordBoundsHelp": "Adjust the length of your response to check it.",
  "question.sampleAnswer": "Sample answer",
  "question.rubric": "Self-assessment rubric",
  "question.selfAssessment": "Self-assessment",
  "question.rating.met": "Met expectations",
  "question.rating.partially-met": "Partially met",
  "question.rating.not-met": "Not met",
  "question.confirmSelfAssessment": "Confirm self-assessment",
  "question.points.one": "{points} point",
  "question.points.other": "{points} points",
  "question.wordCount.one": "{count} word",
  "question.wordCount.other": "{count} words",
  "question.minWords": " (min {min})",
  "question.maxWords": " (max {max})",
  "question.orderingInstruction":
    "Move items with the ↑ and ↓ buttons, with Alt + ↑/↓ on a focused item, or by dragging the handle.",
  "question.shouldBe": "Should be #{position}",
  "question.correctPosition": "Correct position",
  "question.moveUp": 'Move "{item}" up to position {position}',
  "question.moveDown": 'Move "{item}" down to position {position}',
  "question.dragHandle": "Drag to reorder",
  "question.moved": 'Moved "{item}" to position {position} of {total}',
  "question.matchingInstruction": "Select an item on the left, then choose its match on the right.",
  "question.matchingSelectInstruction": "Choose the match for each item.",
  "question.chooseMatch": "Choose a match",
  "question.correctMatch": "Correct match: {text}",
  "question.itemsToMatch": "Items to match",
  "question.availableMatches": "Available matches",
  "question.notMatched": "Not matched",
  "question.clearMatch": "Clear match for item {number}",
  "question.matchAssigned": "Match {number}: {text}",
  "question.rubricPoints": "+{points} pts",
  "question.fillBlanks": "Fill in the blanks",
  "question.blank": "Blank {number}: {name}",
  "question.commandLabel": "{shell} command",
  "question.status.yourAnswer": "Your answer",
  "question.status.correct": "correct",
  "question.status.incorrect": "incorrect",
  "question.status.correctAnswer": "Correct answer",
  "question.status.missed": "Missed",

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
  "results.explanation": "Explanation",

  "shared.title": "Shared result",
  "shared.note":
    "Shared from another attempt and not verified: anyone with a link can create one. Answers are not included.",
  "shared.takeQuiz": "Take this quiz",

  "catalog.search": "Search",
  "catalog.searchPlaceholder": "Search quizzes…",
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
  "catalog.all": "All",
  "catalog.filter.custom": "{label}: {value}",
  "difficulty.beginner": "Beginner",
  "difficulty.intermediate": "Intermediate",
  "difficulty.advanced": "Advanced",
  "catalog.count.one": "{count} quiz",
  "catalog.count.other": "{count} quizzes",
  "catalog.progress.completed": "{count} of {total} quizzes completed",
  "catalog.progress.passed": "{count} of {total} quizzes passed",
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
  "catalog.sourceTitle": "{title}: source",

  "selfReview.title": "Self-assessment review",
  "selfReview.description":
    "Review your written answers against the sample answers and confirm your score before the final results are calculated.",
  "selfReview.finalize": "Finalize score",
  "selfReview.help": "Confirm a self-assessment for each question to continue.",

  "integrity.title": "Integrity mode",
  "integrity.rule.focus":
    "Leaving this page, or switching to another tab, window, or app, is recorded.",
  "integrity.rule.warn": "You will be warned each time you leave.",
  "integrity.rule.submit": "After you leave {count} times, the quiz is submitted automatically.",
  "integrity.rule.fullscreen":
    "The quiz opens in full screen. Leaving full screen counts as leaving the quiz.",
  "integrity.rule.copy": "Copying question text is recorded.",
  "integrity.rule.copyBlocked": "Copying question text is blocked and recorded.",
  "integrity.rule.flashcards": "Flashcards are available after you finish.",
  "integrity.warning.title": "You left the quiz",
  "integrity.warning.body": "Leaving the quiz is recorded ({count} so far).",
  "integrity.warning.remaining.one":
    "If you leave 1 more time, the quiz is submitted automatically.",
  "integrity.warning.remaining.other":
    "If you leave {count} more times, the quiz is submitted automatically.",
  "integrity.warning.return": "Return to the quiz",
  "integrity.warning.fullscreen": "Return to full screen",
  "integrity.log": "Integrity log",
  "integrity.leaves": "Left the quiz: {count}",
  "integrity.fullscreenExits": "Left full screen: {count}",
  "integrity.copies": "Copy attempts: {count}",
  "integrity.none": "Nothing was recorded.",
  "integrity.event.focus-loss": "Left the quiz",
  "integrity.event.fullscreen-exit": "Left full screen",
  "integrity.event.copy": "Copied question text",
  "integrity.shared": "Integrity mode: left the quiz {leaves} times, {copies} copy attempts.",
  "code.copy": "Copy",
  "code.copied": "Copied",
  "code.copyFailed": "Copy failed",
  "code.copyBlocked": "Copying is off",
  "code.copyCode": "Copy code",

  "noscript.quiz": "This quiz requires JavaScript. Please enable it to continue.",
  "noscript.catalog": "Enable JavaScript to search and filter quizzes.",

  "footer.builtWith": "Built with {framework} {version}",
  "footer.links": "Footer",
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
  /** Service worker URL (`offline: true`), or false to remove an old one. */
  serviceWorker?: string | false;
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
