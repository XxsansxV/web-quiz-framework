/**
 * Embeddable client API for web-quiz-framework.
 *
 * ```tsx
 * import { QuizProvider, useQuizContext } from "web-quiz-framework";
 * import "web-quiz-framework/styles.css";
 * ```
 */
export { QuestionFeedback } from "./components/QuestionFeedback";
export type { QuestionFeedbackProps } from "./components/QuestionFeedback";
export { QuestionView } from "./components/questions";
export type { QuestionComponentProps } from "./components/questions";
export { QuizApp } from "./components/QuizApp";
export type { QuizAppProps } from "./components/QuizApp";
export { QuizPlayer } from "./components/QuizPlayer";
export type { QuizPlayerProps } from "./components/QuizPlayer";
export { ResultsView } from "./components/ResultsView";
export type { ResultsViewProps } from "./components/ResultsView";
export { RichContent } from "./components/RichContent";
export type { RichContentProps } from "./components/RichContent";

export { QuizProvider, useQuizContext } from "./QuizProvider";
export type { QuizProviderProps } from "./QuizProvider";
export { useQuiz } from "./useQuiz";
export type { UseQuizOptions, UseQuizResult } from "./useQuiz";
export { createLocalPasswordVerifier } from "./password";
export type { PasswordVerifier } from "./password";
export { createLocalGrader } from "./grader";
export type { QuizGrader } from "./grader";
export { QUIZ_EVENTS_VERSION } from "./events";
export type { QuizEvent } from "./events";

export { createMessages, EN_MESSAGES, MessagesProvider, useTranslate } from "./i18n";
export type {
  MessageKey,
  Messages,
  MessagesProviderProps,
  Translate,
  UiMessagesConfig,
} from "./i18n";

export type { StorageLike } from "./storage";

export type { CompiledQuestion, CompiledQuiz, FeedbackMode, QuizSettings } from "../schema";
