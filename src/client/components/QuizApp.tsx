import type { JSX, TargetedKeyboardEvent } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { remainingSeconds, type Answer, type SessionState } from "../../engine";
import type { CompiledQuiz, FeedbackMode } from "../../schema";
import { capitalize } from "../format";
import { useTranslate, type MessageKey } from "../i18n";
import type { StorageLike } from "../storage";
import { useQuiz } from "../useQuiz";
import { FlashcardApp } from "./FlashcardApp";
import { HintToggle } from "./HintToggle";
import { Icon } from "./Icon";
import { Modal } from "./Modal";
import { QuestionFeedback } from "./QuestionFeedback";
import { initialAnswer, QuestionView } from "./questions";
import { RichContent } from "./RichContent";
import { ResultsView } from "./ResultsView";
import { SettingsMenu } from "./SettingsMenu";

type Stage = "intro" | "answering" | "self-review" | "results" | "flashcards";

/** `off`, the Settings › Print action (opens the dialog), or the browser's own print. */
type PrintMode = "off" | "dialog" | "native";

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

/** Selector for the first control to focus when a question is shown. */
const FIRST_CONTROL =
  "[data-wqf-nav]:not([disabled]), .wqf-text-input:not([disabled]), .wqf-textarea, .wqf-select:not([disabled]), .wqf-ordering__button:not([disabled])";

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

/** Quiz runner: intro page, focused workspace with a question panel, results. */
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
  const [printMode, setPrintMode] = useState<PrintMode>("off");
  const [panelOpen, setPanelOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const panelToggleRef = useRef<HTMLButtonElement>(null);
  const [now, setNow] = useState(() => Date.now());
  const printing = printMode !== "off";
  const immediate = session.feedbackMode === "immediate";

  // Browser printing (Ctrl+P) renders every question, like Settings › Print.
  useEffect(() => {
    const handleBeforePrint = (): void => {
      setPrintMode((mode) => (mode === "off" ? "native" : mode));
    };
    const handleAfterPrint = (): void => {
      setPrintMode("off");
    };
    window.addEventListener("beforeprint", handleBeforePrint);
    window.addEventListener("afterprint", handleAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", handleBeforePrint);
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, []);

  // Settings › Print renders every question first, then opens the dialog.
  useEffect(() => {
    if (printMode === "dialog" && typeof window.print === "function") {
      window.print();
    }
  }, [printMode]);

  // Every screen change starts at the top with focus on the new screen's
  // heading (answering focuses the first answer control instead).
  const firstStage = useRef(true);
  useLayoutEffect(() => {
    if (firstStage.current) {
      firstStage.current = false;
      return;
    }
    setPanelOpen(false);
    if (typeof window.scrollTo === "function") {
      window.scrollTo(0, 0);
    }
    if (stage !== "answering") {
      rootRef.current
        ?.querySelector<HTMLElement>("[data-wqf-heading]")
        ?.focus({ preventScroll: true });
    }
  }, [stage]);

  // Ready the keyboard for answering whenever a new question is shown.
  useLayoutEffect(() => {
    if (stage !== "answering") {
      return;
    }
    const root = contentRef.current;
    if (root === null) {
      return;
    }
    if (layout === "paginated" && !printing) {
      root.querySelector<HTMLElement>(".wqf-question-card")?.scrollIntoView({ block: "start" });
    }
    root.querySelector<HTMLElement>(FIRST_CONTROL)?.focus({ preventScroll: true });
  }, [stage, session.currentQuestionIndex, layout, printing]);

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

  // Opening the question panel focuses the current question's button.
  useLayoutEffect(() => {
    if (!panelOpen) {
      return;
    }
    const panel = rootRef.current?.querySelector<HTMLElement>(".wqf-sidebar--open");
    (
      panel?.querySelector<HTMLElement>(".wqf-navigator__item[aria-current]") ??
      panel?.querySelector<HTMLElement>(".wqf-navigator__item")
    )?.focus();
  }, [panelOpen]);

  const closePanel = (): void => {
    setPanelOpen(false);
    panelToggleRef.current?.focus();
  };

  const questionCount = attemptQuestions.length;
  const progressPercent =
    questionCount === 0 ? 0 : Math.round((answeredCount / questionCount) * 100);

  const timeLimit = quiz.settings.timeLimitSeconds;
  const remainingRaw = remainingSeconds(session, now);
  // Never show more than the limit (the deadline is set a moment after `now`
  // was last sampled).
  const remaining =
    remainingRaw === undefined || timeLimit === undefined
      ? remainingRaw
      : Math.min(remainingRaw, timeLimit);

  // Start the exam clock when answering begins, not while reading the intro.
  useEffect(() => {
    if (stage !== "answering" || timeLimit === undefined || session.deadlineAt !== undefined) {
      return;
    }
    const start = Date.now();
    setNow(start);
    updateDeadline(start + timeLimit * 1000);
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
    setConfirmOpen(false);
    finish({ completedAt: new Date().toISOString() });
    setStage("results");
  }, [remaining, stage, session.status, finish]);

  const handleAnswer = (questionId: string, answer: Answer): void => {
    updateAnswer(questionId, answer);
  };
  const handleNavigate = (index: number): void => {
    if (layout === "scroll") {
      const question = attemptQuestions[index];
      if (question !== undefined) {
        const card = document.getElementById(`wqf-question-${question.id}`);
        card?.scrollIntoView({ behavior: "smooth", block: "start" });
        card?.querySelector<HTMLElement>(FIRST_CONTROL)?.focus({ preventScroll: true });
      }
      return;
    }
    goTo(index);
  };

  const unansweredIndexes = attemptQuestions.flatMap((question, index) =>
    answers[question.id] === undefined ? [index] : [],
  );
  const uncheckedCount = immediate
    ? attemptQuestions.filter(
        (question) => answers[question.id] !== undefined && getResult(question.id) === undefined,
      ).length
    : 0;

  const handleFinish = (): void => {
    setConfirmOpen(false);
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

  /** Finishing asks first while anything is unanswered or unchecked. */
  const requestFinish = (): void => {
    if (unansweredIndexes.length > 0 || uncheckedCount > 0) {
      setConfirmOpen(true);
      return;
    }
    handleFinish();
  };

  const handleRetry = (): void => {
    retry();
    setStage("answering");
  };

  /**
   * Keyboard model: Ctrl/Cmd+Enter next, Shift+Enter previous, Enter selects a
   * focused option, Up/Down arrows move focus within a group of controls.
   */
  const handleQuestionKeyDown = (
    event: TargetedKeyboardEvent<HTMLElement>,
    index: number,
  ): void => {
    if (event.defaultPrevented) {
      return;
    }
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

    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !event.altKey) {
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

  const answering = stage === "answering";
  const paginated = layout === "paginated" && !printing;
  const positionText = t("quiz.position", {
    current: session.currentQuestionIndex + 1,
    total: questionCount,
  });
  const answeredText = t("quiz.answered", { answered: answeredCount, total: questionCount });

  const topbar = (
    <header class="wqf-topbar">
      {stage === "flashcards" ? (
        <button
          type="button"
          class="wqf-icon-button wqf-icon-button--text"
          aria-label={t("common.back")}
          title={t("common.back")}
          onClick={() => {
            setStage(flashcardOrigin);
          }}
        >
          <Icon name="arrow-left" />
          <span class="wqf-icon-button__label">{t("common.back")}</span>
        </button>
      ) : (
        <a
          class="wqf-icon-button wqf-icon-button--text wqf-icon-button--exit"
          href="../../index.html"
          aria-label={t("common.exitQuiz")}
          title={t("common.exitQuiz")}
        >
          <Icon name="close" />
          <span class="wqf-icon-button__label">{t("common.exit")}</span>
        </a>
      )}
      {answering ? (
        <h1 class="wqf-topbar__title">{quiz.title}</h1>
      ) : (
        <p class="wqf-topbar__title">{stage === "intro" ? "" : quiz.title}</p>
      )}
      {answering && (
        <button
          ref={panelToggleRef}
          type="button"
          class="wqf-icon-button wqf-icon-button--text wqf-topbar__questions"
          aria-expanded={panelOpen}
          aria-controls="wqf-question-panel"
          aria-label={`${t("quiz.questions")}: ${paginated ? positionText : answeredText}`}
          onClick={() => {
            setPanelOpen(!panelOpen);
          }}
        >
          <Icon name="list" />
          <span>
            {paginated
              ? `${session.currentQuestionIndex + 1} / ${questionCount}`
              : `${answeredCount} / ${questionCount}`}
          </span>
        </button>
      )}
      {answering && remaining !== undefined && (
        <span
          class={`wqf-timer${remaining <= 60 ? " wqf-timer--warning" : ""}`}
          role="timer"
          aria-label={t("quiz.timeRemaining")}
        >
          <Icon name="clock" />
          <span class="wqf-timer__label">{t("quiz.timeLeft")}</span>
          <span class="wqf-timer__value">{formatDuration(remaining)}</span>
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
          setPrintMode("dialog");
        }}
      />
      {answering && (
        <div class="wqf-topbar__progress" aria-hidden="true">
          <div class="wqf-topbar__progress-bar" style={{ width: `${progressPercent}%` }} />
        </div>
      )}
    </header>
  );

  const renderQuestion = (
    question: (typeof attemptQuestions)[number],
    index: number,
    options: { reviewMode?: boolean; actions?: (canCheck: boolean) => JSX.Element } = {},
  ): JSX.Element => {
    const result = getResult(question.id);
    const locked = isLocked(question.id);
    const canCheck = immediate && result === undefined && !locked && options.reviewMode !== true;
    const answer = answers[question.id];
    const fallback =
      canCheck && answer === undefined ? initialAnswer(question, quiz.slug) : undefined;
    const showCheck = question.type !== "long-answer" && canCheck && !printing;
    const checkBlocked = answer === undefined && fallback === undefined;
    const checkHelpId = `wqf-${question.id}-check-help`;
    return (
      <article
        class="wqf-card wqf-question-card"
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
          answer={answer}
          onChange={(next) => {
            handleAnswer(question.id, next);
          }}
          result={result}
          disabled={locked}
          showCorrectAnswer={quiz.settings.showCorrectAnswer}
          onCheck={canCheck ? () => check(question.id) : undefined}
          seed={quiz.slug}
          optionSeed={
            quiz.settings.shuffleOptions ? `${session.seed}:${question.id}:options` : undefined
          }
          reviewMode={options.reviewMode}
        />
        {question.hint !== undefined && <HintToggle html={question.hint} />}
        {result !== undefined && (
          <QuestionFeedback result={result} explanation={question.explanation} />
        )}
        {(showCheck || options.actions !== undefined) && (
          <div class="wqf-question-card__actions">
            {showCheck && (
              <button
                type="button"
                class="wqf-button wqf-button--primary"
                disabled={checkBlocked}
                aria-describedby={checkBlocked ? checkHelpId : undefined}
                onClick={() => check(question.id, fallback)}
              >
                {t("quiz.check")}
              </button>
            )}
            {showCheck && checkBlocked && (
              <span id={checkHelpId} class="wqf-visually-hidden">
                {t("quiz.checkHelp")}
              </span>
            )}
            {options.actions?.(canCheck)}
          </div>
        )}
      </article>
    );
  };

  /** Previous / Next, with Next becoming Finish on the last question. */
  const paginationActions = (index: number, canCheck: boolean): JSX.Element => {
    const isLast = index >= questionCount - 1;
    // One primary action: Check while the question is unchecked, then Next.
    const forward = canCheck ? "wqf-button--secondary" : "wqf-button--primary";
    return (
      <nav class="wqf-pagination" aria-label={t("quiz.pagination")}>
        <button
          type="button"
          class="wqf-button wqf-button--quiet wqf-pagination__previous"
          disabled={index === 0}
          onClick={() => handleNavigate(index - 1)}
        >
          <Icon name="arrow-left" />
          {t("quiz.previous")}
        </button>
        {isLast ? (
          <button type="button" class={`wqf-button ${forward}`} onClick={requestFinish}>
            {t("quiz.finish")}
          </button>
        ) : (
          <button
            type="button"
            class={`wqf-button ${forward}`}
            onClick={() => handleNavigate(index + 1)}
          >
            {t("quiz.next")}
            <Icon name="arrow-right" />
          </button>
        )}
      </nav>
    );
  };

  if (stage === "intro") {
    return (
      <div class="wqf-root wqf-root--quiz" ref={rootRef}>
        {topbar}
        <main id="wqf-main" class="wqf-card wqf-intro-screen">
          <h1 class="wqf-intro-screen__title" tabIndex={-1} data-wqf-heading>
            {quiz.title}
          </h1>
          {quiz.description !== "" && (
            <p class="wqf-intro-screen__description">{quiz.description}</p>
          )}
          <ul class="wqf-meta">
            <li>
              {t(questionCount === 1 ? "intro.questionCount.one" : "intro.questionCount.other", {
                count: questionCount,
              })}
            </li>
            {quiz.estimatedMinutes !== undefined && (
              <li>{t("intro.minutes", { minutes: quiz.estimatedMinutes })}</li>
            )}
            {quiz.difficulty !== undefined && <li>{capitalize(quiz.difficulty)}</li>}
            {quiz.category !== undefined && <li>{quiz.category}</li>}
          </ul>
          {quiz.intro !== undefined && (
            <RichContent html={quiz.intro} class="wqf-intro-screen__content" />
          )}
          <div class="wqf-intro-screen__actions">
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
              class="wqf-button wqf-button--quiet wqf-button--large"
              onClick={() => {
                setFlashcardOrigin("intro");
                setStage("flashcards");
              }}
            >
              {t("flashcards.start")}
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (stage === "flashcards") {
    return (
      <div class="wqf-root wqf-root--quiz" ref={rootRef}>
        {topbar}
        <FlashcardApp quiz={quiz} onExit={() => setStage(flashcardOrigin)} />
      </div>
    );
  }

  if (stage === "results") {
    return (
      <div class="wqf-root wqf-root--quiz" ref={rootRef}>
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
      <div class="wqf-root wqf-root--quiz" ref={rootRef}>
        {topbar}
        <main id="wqf-main" class="wqf-content wqf-self-review">
          <header class="wqf-stage-header">
            <h1 class="wqf-stage-header__title" tabIndex={-1} data-wqf-heading>
              {t("selfReview.title")}
            </h1>
            <p class="wqf-stage-header__description">{t("selfReview.description")}</p>
          </header>
          {reviewQuestionIds.map((questionId) => {
            const index = attemptQuestions.findIndex((question) => question.id === questionId);
            const question = attemptQuestions[index];
            return question === undefined
              ? null
              : renderQuestion(question, index, { reviewMode: true });
          })}
          <div class="wqf-finish-bar">
            {!allReviewed && (
              <p id="wqf-self-review-help" class="wqf-help">
                {t("selfReview.help")}
              </p>
            )}
            <button
              type="button"
              class="wqf-button wqf-button--primary"
              disabled={!allReviewed}
              aria-describedby={allReviewed ? undefined : "wqf-self-review-help"}
              onClick={() => {
                finish({ completedAt: new Date().toISOString() });
                setStage("results");
              }}
            >
              {t("selfReview.finalize")}
            </button>
          </div>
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
        const current = paginated && index === session.currentQuestionIndex;
        return (
          <button
            key={question.id}
            type="button"
            class={`wqf-navigator__item wqf-navigator__item--${state}`}
            data-wqf-status={result?.status}
            aria-current={current ? "step" : undefined}
            onClick={() => {
              setPanelOpen(false);
              handleNavigate(index);
            }}
          >
            {index + 1}
            <span class="wqf-visually-hidden"> {t(`quiz.state.${state}` as MessageKey)}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div class="wqf-root wqf-root--quiz" ref={rootRef}>
      {topbar}
      <div class="wqf-workspace">
        <main id="wqf-main" class="wqf-content" ref={contentRef}>
          {!paginated ? (
            <>
              <div class="wqf-question-list">
                {attemptQuestions.map((question, index) => renderQuestion(question, index))}
              </div>
              {!printing && (
                <div class="wqf-finish-bar">
                  <p class="wqf-finish-bar__status">{answeredText}</p>
                  <button
                    type="button"
                    class="wqf-button wqf-button--primary"
                    onClick={requestFinish}
                  >
                    {t("quiz.finish")}
                  </button>
                </div>
              )}
            </>
          ) : (
            currentQuestion !== undefined &&
            renderQuestion(currentQuestion, session.currentQuestionIndex, {
              actions: (canCheck) => paginationActions(session.currentQuestionIndex, canCheck),
            })
          )}
        </main>

        <aside
          id="wqf-question-panel"
          class={`wqf-sidebar${panelOpen ? " wqf-sidebar--open" : ""}`}
          aria-labelledby="wqf-question-panel-title"
          onKeyDown={(event) => {
            if (event.key === "Escape" && panelOpen) {
              event.preventDefault();
              closePanel();
            }
          }}
        >
          <div class="wqf-sidebar__header">
            <h2 id="wqf-question-panel-title" class="wqf-eyebrow">
              {t("quiz.questions")}
            </h2>
            <button
              type="button"
              class="wqf-icon-button wqf-icon-button--quiet wqf-sidebar__close"
              aria-label={t("common.close")}
              title={t("common.close")}
              onClick={closePanel}
            >
              <Icon name="close" />
            </button>
          </div>
          {navigator}
          <div class="wqf-sidebar__progress">
            <div class="wqf-progress" aria-hidden="true">
              <div class="wqf-progress__bar" style={{ width: `${progressPercent}%` }} />
            </div>
            <p class="wqf-progress__label">{answeredText}</p>
          </div>
        </aside>
        {panelOpen && <div class="wqf-sidebar-backdrop" aria-hidden="true" onClick={closePanel} />}
      </div>

      {confirmOpen && (
        <Modal
          labelledBy="wqf-confirm-title"
          class="wqf-confirm"
          onClose={() => {
            setConfirmOpen(false);
          }}
        >
          <h2 id="wqf-confirm-title" class="wqf-dialog__title">
            {t("confirm.title")}
          </h2>
          {unansweredIndexes.length > 0 && (
            <>
              <p>
                {t(
                  unansweredIndexes.length === 1
                    ? "confirm.unanswered.one"
                    : "confirm.unanswered.other",
                  { count: unansweredIndexes.length },
                )}
              </p>
              <ul class="wqf-confirm__list">
                {unansweredIndexes.map((index) => (
                  <li key={index}>
                    <button
                      type="button"
                      class="wqf-button wqf-button--secondary wqf-button--small"
                      onClick={() => {
                        setConfirmOpen(false);
                        handleNavigate(index);
                      }}
                    >
                      {t("confirm.goTo", { number: index + 1 })}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {uncheckedCount > 0 && (
            <p>
              {t(uncheckedCount === 1 ? "confirm.unchecked.one" : "confirm.unchecked.other", {
                count: uncheckedCount,
              })}
            </p>
          )}
          <div class="wqf-dialog__actions">
            <button
              type="button"
              class="wqf-button wqf-button--secondary"
              autoFocus
              onClick={() => {
                setConfirmOpen(false);
              }}
            >
              {t("confirm.keepAnswering")}
            </button>
            <button type="button" class="wqf-button wqf-button--primary" onClick={handleFinish}>
              {t("confirm.finish")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
