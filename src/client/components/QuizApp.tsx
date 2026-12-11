import type { JSX, TargetedKeyboardEvent } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { remainingSeconds, type Answer, type SessionState } from "../../engine";
import type { CompiledQuiz, FeedbackMode } from "../../schema";
import { useTranslate, type MessageKey } from "../i18n";
import type { StorageLike } from "../storage";
import { useQuiz } from "../useQuiz";
import { FlashcardApp } from "./FlashcardApp";
import { HintToggle } from "./HintToggle";
import { QuestionFeedback } from "./QuestionFeedback";
import { QuestionView } from "./questions";
import { RichContent } from "./RichContent";
import { ResultsView } from "./ResultsView";
import { SettingsMenu } from "./SettingsMenu";

type Stage = "intro" | "answering" | "self-review" | "results" | "flashcards";

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function hasAttemptProgress(session: SessionState): boolean {
  return (
    Object.keys(session.answers).length > 0 ||
    session.checkedQuestionIds.length > 0 ||
    session.currentQuestionIndex > 0 ||
    session.deadlineAt !== undefined
  );
}

export interface QuizAppProps {
  quiz: CompiledQuiz;
  /** Overrides `settings.layout`. */
  layout?: "paginated" | "scroll";
  /** Show the intro page when the quiz has one (default true). */
  showIntro?: boolean;
  initialFeedbackMode?: FeedbackMode;
  seed?: string;
  storage?: StorageLike;
}

/** Quiz runner: intro page, focused workspace with side navigator, results. */
export function QuizApp({
  quiz,
  layout: layoutOverride,
  showIntro = true,
  initialFeedbackMode,
  seed,
  storage,
}: QuizAppProps): JSX.Element {
  const t = useTranslate();
  const quizState = useQuiz({ quiz, initialFeedbackMode, seed, storage });
  const {
    session,
    questions: attemptQuestions,
    currentQuestion,
    answers,
    answeredCount,
    score: sessionScore,
    getResult,
    isLocked,
    setAnswer: updateAnswer,
    check,
    setFeedbackMode,
    goTo,
    finish,
    retry,
    setDeadline: updateDeadline,
  } = quizState;
  const layout = layoutOverride ?? quiz.settings.layout;
  const [stage, setStage] = useState<Stage>(() => {
    if (session.status === "completed") {
      return "results";
    }
    return quiz.intro !== undefined && showIntro ? "intro" : "answering";
  });
  const canResume = hasAttemptProgress(session);
  const [reviewQuestionIds, setReviewQuestionIds] = useState<string[]>([]);
  const [flashcardOrigin, setFlashcardOrigin] = useState<Stage>("intro");
  const [printMode, setPrintMode] = useState(false);
  const contentRef = useRef<HTMLElement>(null);
  const [now, setNow] = useState(() => Date.now());

  // Print/handout mode renders every question before invoking the print dialog.
  useEffect(() => {
    if (!printMode) {
      return;
    }
    const handleAfterPrint = (): void => {
      setPrintMode(false);
    };
    window.addEventListener("afterprint", handleAfterPrint);
    if (typeof window.print === "function") {
      window.print();
    }
    return () => {
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [printMode]);

  // Ready the keyboard for answering whenever a new question is shown.
  useLayoutEffect(() => {
    if (stage !== "answering") {
      return;
    }
    const root = contentRef.current;
    if (root === null) {
      return;
    }
    if (layout === "paginated" && !printMode) {
      root.querySelector<HTMLElement>(".wqf-question-card")?.scrollIntoView({ block: "start" });
    }
    root
      .querySelector<HTMLElement>(
        "[data-wqf-nav]:not([disabled]), .wqf-text-input, .wqf-textarea, .wqf-select, .wqf-ordering__button:not([disabled])",
      )
      ?.focus({ preventScroll: true });
  }, [stage, session.currentQuestionIndex, layout, printMode]);

  // After checking, focus the feedback so keyboard flow continues from there.
  const checkedCount = session.checkedQuestionIds.length;
  useLayoutEffect(() => {
    if (checkedCount === 0) {
      return;
    }
    contentRef.current
      ?.querySelector<HTMLElement>("[data-wqf-feedback]")
      ?.focus({ preventScroll: true });
  }, [checkedCount]);

  const questionCount = attemptQuestions.length;
  const progressPercent =
    questionCount === 0 ? 0 : Math.round((answeredCount / questionCount) * 100);

  const timeLimit = quiz.settings.timeLimitSeconds;
  const remaining = remainingSeconds(session, now);

  // Start the exam clock when answering begins, not while reading the intro.
  useEffect(() => {
    if (stage !== "answering" || timeLimit === undefined || session.deadlineAt !== undefined) {
      return;
    }
    updateDeadline(Date.now() + timeLimit * 1000);
  }, [stage, timeLimit, session.deadlineAt, updateDeadline]);

  useEffect(() => {
    if (session.deadlineAt === undefined) {
      return;
    }
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(interval);
    };
  }, [session.deadlineAt]);

  // Time up: auto-submit and show results.
  useEffect(() => {
    if (remaining !== 0 || stage !== "answering" || session.status !== "in-progress") {
      return;
    }
    finish({ completedAt: new Date().toISOString() });
    setStage("results");
  }, [remaining, stage, session.status, finish]);

  const handleAnswer = (questionId: string, answer: Answer): void => {
    updateAnswer(questionId, answer);
  };
  const handleCheck = (questionId: string): void => {
    check(questionId);
  };
  const handleNavigate = (index: number): void => {
    if (layout === "scroll") {
      const question = attemptQuestions[index];
      if (question !== undefined) {
        document
          .getElementById(`wqf-question-${question.id}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    goTo(index);
  };

  const handleFinish = (): void => {
    const needsReview = sessionScore.results
      .filter((result) => result.status === "needs-self-review")
      .map((result) => result.questionId);
    if (needsReview.length > 0) {
      // Freeze the list: confirming one rubric must not unmount the others.
      setReviewQuestionIds(needsReview);
      setStage("self-review");
      return;
    }
    finish({ completedAt: new Date().toISOString() });
    setStage("results");
  };

  const handleRetry = (): void => {
    retry();
    setStage("answering");
  };

  /**
   * Keyboard model: Ctrl/Cmd+Enter next, Shift+Enter previous, Enter selects a
   * focused option or checks it when already selected, arrows move option focus.
   */
  const handleQuestionKeyDown = (
    event: TargetedKeyboardEvent<HTMLElement>,
    index: number,
  ): void => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (index < questionCount - 1) {
        handleNavigate(index + 1);
      }
      return;
    }
    if (event.key === "Enter" && event.shiftKey) {
      event.preventDefault();
      if (index > 0) {
        handleNavigate(index - 1);
      }
      return;
    }

    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const group = target.dataset["wqfNav"];
      if (group === undefined) {
        return;
      }
      const items = [
        ...event.currentTarget.querySelectorAll<HTMLElement>(`[data-wqf-nav="${group}"]`),
      ].filter((element) => !element.hasAttribute("disabled"));
      const currentIndex = items.indexOf(target);
      if (currentIndex < 0) {
        return;
      }
      const next = items[event.key === "ArrowDown" ? currentIndex + 1 : currentIndex - 1];
      if (next !== undefined) {
        event.preventDefault();
        next.focus();
      }
      return;
    }

    if (
      event.key === "Enter" &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey &&
      target instanceof HTMLInputElement &&
      (target.type === "radio" || target.type === "checkbox")
    ) {
      event.preventDefault();
      // Enter mirrors a click: selects a radio, toggles a checkbox. Grading is
      // always an explicit action on the Check answer button.
      target.click();
    }
  };

  const topbar = (
    <header class="wqf-topbar">
      <a
        class="wqf-icon-button wqf-icon-button--text wqf-icon-button--exit"
        href="../../index.html"
        aria-label={t("common.exitQuiz")}
        title={t("common.exitQuiz")}
      >
        <span aria-hidden="true">✕</span>
        <span class="wqf-icon-button__label">{t("common.exit")}</span>
      </a>
      <h1 class="wqf-topbar__title">{quiz.title}</h1>
      {stage === "answering" && remaining !== undefined && (
        <span
          class={`wqf-timer${remaining <= 60 ? " wqf-timer--warning" : ""}`}
          role="timer"
          aria-label={t("quiz.timeRemaining")}
        >
          {formatDuration(remaining)}
        </span>
      )}
      <SettingsMenu
        feedbackMode={session.feedbackMode}
        onFeedbackModeChange={(mode) => {
          setFeedbackMode(mode);
        }}
        allowFeedbackModeToggle={quiz.settings.allowFeedbackModeToggle}
        defaultColorScheme={quiz.settings.colorScheme}
        quizSlug={quiz.slug}
        onPrint={() => {
          setPrintMode(true);
        }}
      />
    </header>
  );

  const renderQuestion = (
    question: (typeof attemptQuestions)[number],
    index: number,
    options: { reviewMode?: boolean } = {},
  ): JSX.Element => {
    const result = getResult(question.id);
    const locked = isLocked(question.id);
    const immediate = session.feedbackMode === "immediate";
    const canCheck = immediate && result === undefined && !locked;
    return (
      <article
        class="wqf-question-card"
        key={question.id}
        id={`wqf-question-${question.id}`}
        aria-labelledby={`wqf-q-${index}`}
        onKeyDown={(event) => handleQuestionKeyDown(event, index)}
      >
        <header class="wqf-question-card__header">
          <h2 id={`wqf-q-${index}`} class="wqf-question-card__title">
            {t("quiz.question", { number: index + 1 })}
            {question.title === undefined ? "" : `: ${question.title}`}
          </h2>
        </header>
        <QuestionView
          question={question}
          answer={answers[question.id]}
          onChange={(answer) => {
            handleAnswer(question.id, answer);
          }}
          result={result}
          disabled={locked}
          showCorrectAnswer={quiz.settings.showCorrectAnswer}
          onCheck={canCheck ? () => handleCheck(question.id) : undefined}
          seed={quiz.slug}
          optionSeed={
            quiz.settings.shuffleOptions ? `${session.seed}:${question.id}:options` : undefined
          }
          reviewMode={options.reviewMode}
        />
        {question.type !== "long-answer" && canCheck && (
          <button
            type="button"
            class="wqf-button"
            disabled={answers[question.id] === undefined}
            onClick={() => handleCheck(question.id)}
          >
            {t("quiz.check")}
          </button>
        )}
        {question.hint !== undefined && <HintToggle html={question.hint} />}
        {result !== undefined && (
          <QuestionFeedback result={result} explanation={question.explanation} />
        )}
      </article>
    );
  };

  if (stage === "intro") {
    return (
      <div class="wqf-root wqf-root--quiz">
        {topbar}
        <main class="wqf-intro-screen">
          {quiz.description !== "" && (
            <p class="wqf-intro-screen__description">{quiz.description}</p>
          )}
          <ul class="wqf-intro-screen__meta">
            <li>
              {t(questionCount === 1 ? "intro.questionCount.one" : "intro.questionCount.other", {
                count: questionCount,
              })}
            </li>
            {quiz.estimatedMinutes !== undefined && (
              <li>{t("intro.minutes", { minutes: quiz.estimatedMinutes })}</li>
            )}
            {quiz.difficulty !== undefined && <li>{quiz.difficulty}</li>}
            {quiz.category !== undefined && <li>{quiz.category}</li>}
          </ul>
          {quiz.intro !== undefined && (
            <RichContent html={quiz.intro} class="wqf-intro-screen__content" />
          )}
          <button
            type="button"
            class="wqf-button wqf-button--primary wqf-button--large"
            onClick={() => {
              setStage("answering");
            }}
          >
            {canResume ? t("intro.resume") : t("intro.start")}
          </button>
          {canResume && (
            <button
              type="button"
              class="wqf-button wqf-button--secondary wqf-button--large"
              onClick={() => {
                retry();
                setStage("answering");
              }}
            >
              {t("intro.startOver")}
            </button>
          )}
          <button
            type="button"
            class="wqf-button wqf-button--secondary wqf-button--large"
            onClick={() => {
              setFlashcardOrigin("intro");
              setStage("flashcards");
            }}
          >
            {t("flashcards.start")}
          </button>
        </main>
      </div>
    );
  }

  if (stage === "flashcards") {
    return (
      <div class="wqf-root wqf-root--quiz">
        {topbar}
        <FlashcardApp quiz={quiz} onExit={() => setStage(flashcardOrigin)} />
      </div>
    );
  }

  if (stage === "results") {
    return (
      <div class="wqf-root wqf-root--quiz">
        {topbar}
        <ResultsView
          quiz={quiz}
          session={session}
          onRetry={handleRetry}
          onStudy={() => {
            setFlashcardOrigin("results");
            setStage("flashcards");
          }}
        />
      </div>
    );
  }

  if (stage === "self-review") {
    const allReviewed = reviewQuestionIds.every((questionId) => {
      const answer = answers[questionId];
      return answer?.type === "long-answer" && answer.selfAssessment !== undefined;
    });
    return (
      <div class="wqf-root wqf-root--quiz">
        {topbar}
        <main class="wqf-content">
          <section class="wqf-self-review" aria-labelledby="wqf-self-review-title">
            <h2 id="wqf-self-review-title">{t("selfReview.title")}</h2>
            <p>{t("selfReview.description")}</p>
            {reviewQuestionIds.map((questionId) => {
              const index = attemptQuestions.findIndex((question) => question.id === questionId);
              const question = attemptQuestions[index];
              if (question === undefined) {
                return null;
              }
              return (
                <article key={question.id} class="wqf-question-card">
                  <h3 class="wqf-question-card__title">
                    Question {index + 1}
                    {question.title === undefined ? "" : `: ${question.title}`}
                  </h3>
                  {renderQuestion(question, index, { reviewMode: true })}
                </article>
              );
            })}
            <button
              type="button"
              class="wqf-button wqf-button--primary"
              disabled={!allReviewed}
              onClick={() => {
                finish({ completedAt: new Date().toISOString() });
                setStage("results");
              }}
            >
              {t("selfReview.finalize")}
            </button>
          </section>
        </main>
      </div>
    );
  }

  const navigator = (
    <nav class="wqf-navigator" aria-label={t("quiz.navigator")}>
      {attemptQuestions.map((question, index) => {
        const result = getResult(question.id);
        const answered = answers[question.id] !== undefined;
        const state = result?.status ?? (answered ? "answered" : "unanswered");
        return (
          <button
            key={question.id}
            type="button"
            class={`wqf-navigator__item wqf-navigator__item--${state}`}
            aria-current={index === session.currentQuestionIndex ? "true" : undefined}
            onClick={() => handleNavigate(index)}
          >
            {index + 1}
            <span class="wqf-visually-hidden"> {t(`quiz.state.${state}` as MessageKey)}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div class="wqf-root wqf-root--quiz">
      {topbar}
      <div class="wqf-workspace">
        <main class="wqf-content" ref={contentRef}>
          {printMode || layout === "scroll" ? (
            <div class="wqf-question-list">
              {attemptQuestions.map((question, index) => renderQuestion(question, index))}
            </div>
          ) : (
            currentQuestion !== undefined && (
              <div class="wqf-paginated">
                {renderQuestion(currentQuestion, session.currentQuestionIndex)}
                <div class="wqf-pagination">
                  <button
                    type="button"
                    class="wqf-button wqf-button--secondary"
                    disabled={session.currentQuestionIndex === 0}
                    onClick={() => handleNavigate(session.currentQuestionIndex - 1)}
                  >
                    {t("quiz.previous")}
                  </button>
                  <button
                    type="button"
                    class="wqf-button wqf-button--primary"
                    disabled={session.currentQuestionIndex >= questionCount - 1}
                    onClick={() => handleNavigate(session.currentQuestionIndex + 1)}
                  >
                    {t("quiz.next")}
                  </button>
                </div>
              </div>
            )
          )}
        </main>

        <aside class="wqf-sidebar" aria-label={t("quiz.progress")}>
          {navigator}
          <div class="wqf-sidebar__progress">
            <div class="wqf-progress" aria-hidden="true">
              <div class="wqf-progress__bar" style={{ width: `${progressPercent}%` }} />
            </div>
            <p class="wqf-progress__label">
              {t("quiz.answered", { answered: answeredCount, total: questionCount })}
            </p>
          </div>
          <button
            type="button"
            class="wqf-button wqf-button--primary wqf-button--block"
            onClick={handleFinish}
          >
            {session.feedbackMode === "immediate" ? t("quiz.finish") : t("quiz.submit")}
          </button>
        </aside>
      </div>
    </div>
  );
}
