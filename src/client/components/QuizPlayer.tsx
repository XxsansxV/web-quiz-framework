import type { JSX } from "preact";
import type { AttemptSummary } from "../../engine";
import type { CompiledQuiz, FeedbackMode } from "../../schema";
import { useTranslate } from "../i18n";
import type { StorageLike } from "../storage";
import { useQuiz } from "../useQuiz";
import { HintToggle } from "./HintToggle";
import { QuestionFeedback } from "./QuestionFeedback";
import { QuestionView } from "./questions";

export interface QuizPlayerProps {
  quiz: CompiledQuiz;
  storage?: StorageLike;
  /** Distinct localStorage key when several players share a page. */
  storageKey?: string;
  /** Set to false for stateless embeds (default true). */
  persist?: boolean;
  seed?: string;
  initialFeedbackMode?: FeedbackMode;
  /** Called after the attempt is submitted. */
  onComplete?: (summary: AttemptSummary) => void;
  class?: string;
}

/**
 * Compact one-question-at-a-time player for embedding in another page.
 * Lower-level pieces (`useQuiz`, `QuestionView`, `QuestionFeedback`) stay
 * exported for fully custom interfaces.
 */
export function QuizPlayer({
  quiz,
  storage,
  storageKey,
  persist,
  seed,
  initialFeedbackMode,
  onComplete,
  class: className,
}: QuizPlayerProps): JSX.Element {
  const t = useTranslate();
  const state = useQuiz({ quiz, storage, storageKey, persist, seed, initialFeedbackMode });
  const question = state.currentQuestion;
  const lastAttempt = state.session.lastAttempt;

  const submit = (): void => {
    const summary = state.finish({ completedAt: new Date().toISOString() });
    onComplete?.(summary);
  };

  if (state.isComplete && lastAttempt !== undefined) {
    return (
      <div class={`wqf-player${className === undefined ? "" : ` ${className}`}`}>
        <section class="wqf-player__summary" aria-labelledby={`wqf-player-results-${quiz.slug}`}>
          <h2 id={`wqf-player-results-${quiz.slug}`}>{t("results.title")}</h2>
          <p class="wqf-results__score">
            {lastAttempt.score} / {lastAttempt.maxScore} <span>({lastAttempt.percentage}%)</span>
          </p>
          <p class={`wqf-badge ${lastAttempt.passed ? "wqf-badge--passed" : "wqf-badge--failed"}`}>
            {lastAttempt.passed ? t("results.passed") : t("results.notPassed")}
          </p>
          {quiz.settings.allowRetry && (
            <button
              type="button"
              class="wqf-button wqf-button--primary"
              onClick={() => state.retry()}
            >
              {t("results.retry")}
            </button>
          )}
        </section>
      </div>
    );
  }

  if (question === undefined) {
    return <div class={`wqf-player${className === undefined ? "" : ` ${className}`}`} />;
  }

  const result = state.getResult(question.id);
  const canCheck =
    state.feedbackMode === "immediate" && result === undefined && !state.isLocked(question.id);

  return (
    <div class={`wqf-player${className === undefined ? "" : ` ${className}`}`}>
      <header class="wqf-player__header">
        <span class="wqf-player__counter">
          {t("quiz.question", { number: state.currentIndex + 1 })}
        </span>
        {question.title !== undefined && <h2 class="wqf-player__title">{question.title}</h2>}
      </header>
      <QuestionView
        question={question}
        answer={state.answers[question.id]}
        onChange={(answer) => state.setAnswer(question.id, answer)}
        result={result}
        disabled={state.isLocked(question.id)}
        showCorrectAnswer={quiz.settings.showCorrectAnswer}
        onCheck={canCheck ? () => state.check(question.id) : undefined}
        seed={quiz.slug}
        optionSeed={
          quiz.settings.shuffleOptions ? `${state.session.seed}:${question.id}:options` : undefined
        }
      />
      {question.type !== "long-answer" && canCheck && (
        <button
          type="button"
          class="wqf-button"
          disabled={state.answers[question.id] === undefined}
          onClick={() => state.check(question.id)}
        >
          {t("quiz.check")}
        </button>
      )}
      {question.hint !== undefined && <HintToggle html={question.hint} />}
      {result !== undefined && (
        <QuestionFeedback result={result} explanation={question.explanation} />
      )}
      <div class="wqf-pagination">
        <button
          type="button"
          class="wqf-button wqf-button--secondary"
          disabled={state.currentIndex === 0}
          onClick={state.previous}
        >
          {t("quiz.previous")}
        </button>
        {state.currentIndex < state.questions.length - 1 ? (
          <button type="button" class="wqf-button wqf-button--primary" onClick={state.next}>
            {t("quiz.next")}
          </button>
        ) : (
          <button type="button" class="wqf-button wqf-button--primary" onClick={submit}>
            {t("quiz.submit")}
          </button>
        )}
      </div>
    </div>
  );
}
