import type { JSX } from "preact";
import { hasResponse, type AttemptSummary } from "../../engine";
import type { CompiledQuiz, FeedbackMode } from "../../schema";
import { useTranslate } from "../i18n";
import type { StorageLike } from "../storage";
import { useQuiz } from "../useQuiz";
import { formatNumber } from "../format";
import { HintToggle } from "./HintToggle";
import { Icon } from "./Icon";
import { QuestionFeedback } from "./QuestionFeedback";
import { initialAnswer, QuestionView } from "./questions";
import { useContentLang } from "../content-lang";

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
  const contentLang = useContentLang();
  const state = useQuiz({ quiz, storage, storageKey, persist, seed, initialFeedbackMode });
  const question = state.currentQuestion;
  const lastAttempt = state.session.lastAttempt;

  const submit = async (): Promise<void> => {
    const summary = await state.finish({ completedAt: new Date().toISOString() });
    onComplete?.(summary);
  };

  if (state.isComplete && lastAttempt !== undefined) {
    return (
      <div class={`wqf-player${className === undefined ? "" : ` ${className}`}`}>
        <section class="wqf-player__summary" aria-labelledby={`wqf-player-results-${quiz.slug}`}>
          <h2 id={`wqf-player-results-${quiz.slug}`}>{t("results.title")}</h2>
          <p class="wqf-results__score">
            {formatNumber(lastAttempt.score)} / {formatNumber(lastAttempt.maxScore)}{" "}
            <span>({formatNumber(lastAttempt.percentage)}%)</span>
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
  const answer = state.answers[question.id];
  const fallback =
    canCheck && answer === undefined ? initialAnswer(question, quiz.slug) : undefined;
  const checkBlocked = !hasResponse(answer) && fallback === undefined;
  const isLast = state.currentIndex >= state.questions.length - 1;
  // One primary action: Check while the question is unchecked, then Next/Finish.
  const forward = canCheck ? "wqf-button--secondary" : "wqf-button--primary";

  return (
    <div class={`wqf-player${className === undefined ? "" : ` ${className}`}`}>
      <header class="wqf-player__header">
        <span class="wqf-eyebrow wqf-player__counter">
          {t("quiz.position", {
            current: state.currentIndex + 1,
            total: state.questions.length,
          })}
        </span>
        {question.title !== undefined && (
          <h2 class="wqf-player__title" {...contentLang}>
            {question.title}
          </h2>
        )}
      </header>
      <QuestionView
        question={question}
        answer={answer}
        onChange={(answer) => state.setAnswer(question.id, answer)}
        result={result}
        disabled={state.isLocked(question.id)}
        showCorrectAnswer={quiz.settings.showCorrectAnswer}
        onCheck={canCheck && !checkBlocked ? () => state.check(question.id, fallback) : undefined}
        seed={quiz.slug}
        optionSeed={
          quiz.settings.shuffleOptions ? `${state.session.seed}:${question.id}:options` : undefined
        }
      />
      {question.hint !== undefined && <HintToggle html={question.hint} />}
      {result !== undefined && (
        <QuestionFeedback result={result} explanation={question.explanation} />
      )}
      <div class="wqf-question-card__actions">
        {question.type !== "long-answer" && canCheck && (
          <button
            type="button"
            class="wqf-button wqf-button--primary"
            disabled={checkBlocked}
            onClick={() => state.check(question.id, fallback)}
          >
            {t("quiz.check")}
          </button>
        )}
        <nav class="wqf-pagination" aria-label={t("quiz.pagination")}>
          <button
            type="button"
            class="wqf-button wqf-button--quiet wqf-pagination__previous"
            disabled={state.currentIndex === 0}
            onClick={state.previous}
          >
            <Icon name="arrow-left" />
            {t("quiz.previous")}
          </button>
          {isLast ? (
            <button
              key={`finish-${forward}`}
              type="button"
              class={`wqf-button ${forward}`}
              onClick={() => void submit()}
            >
              {t("quiz.finish")}
            </button>
          ) : (
            <button
              key={`next-${forward}`}
              type="button"
              class={`wqf-button ${forward}`}
              onClick={state.next}
            >
              {t("quiz.next")}
              <Icon name="arrow-right" />
            </button>
          )}
        </nav>
      </div>
    </div>
  );
}
