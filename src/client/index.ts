/**
 * Embeddable client API for web-quiz-framework.
 *
 * ```tsx
 * import { QuizProvider, useQuizContext } from "web-quiz-framework";
 * import "web-quiz-framework/styles.css";
 * ```
 */
export { CatalogApp } from "./components/CatalogApp";
export type { CatalogAppProps, CatalogData, CatalogQuizEntry } from "./components/CatalogApp";
export { FlashcardApp } from "./components/FlashcardApp";
export type { FlashcardAppProps } from "./components/FlashcardApp";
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
export { RichContent, htmlToText } from "./components/RichContent";
export type { RichContentProps } from "./components/RichContent";
export { SettingsMenu } from "./components/SettingsMenu";
export type { SettingsMenuProps } from "./components/SettingsMenu";

export { QuizProvider, useQuizContext } from "./QuizProvider";
export type { QuizProviderProps } from "./QuizProvider";
export { useQuiz } from "./useQuiz";
export type { UseQuizOptions, UseQuizResult } from "./useQuiz";

export { createMessages, EN_MESSAGES, formatMessage, MessagesProvider, useTranslate } from "./i18n";
export type {
  MessageKey,
  Messages,
  MessagesProviderProps,
  Translate,
  UiMessagesConfig,
} from "./i18n";

export { resolveColorScheme, useColorScheme } from "./useColorScheme";
export type { StorageLike } from "./storage";

export type { CompiledQuestion, CompiledQuiz, FeedbackMode, QuizSettings } from "../schema";
