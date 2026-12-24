import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { hasResponse, needsSelfReview, type SessionState } from "../../engine";
import type { CompiledQuestion, CompiledQuiz, FeedbackMode } from "../../schema";
import type { QuizEvent } from "../events";
import type { QuizGrader } from "../grader";
import { requestFullscreen, useIntegrityMonitor } from "../hooks/useIntegrityMonitor";
import { useTranslate } from "../i18n";
import type { StorageLike } from "../storage";
import { useQuiz } from "../useQuiz";
import { ContentLangContext } from "../content-lang";
import { FlashcardApp } from "./FlashcardApp";
import { FinishDialog } from "./quiz/FinishDialog";
import { IntegrityWarning } from "./quiz/IntegrityWarning";
import { IntroStage } from "./quiz/IntroStage";
import { PasswordDialog } from "./quiz/PasswordDialog";
import {
  FIRST_CONTROL,
  chooseByDigit,
  handleQuestionKeyDown,
  isChoiceShortcut,
  isHelpShortcut,
  isPreviousShortcut,
  isPrimaryShortcut,
  pressKey,
  runQuestionPrimary,
} from "./quiz/keyboard";
import { Pagination } from "./quiz/Pagination";
import { QuestionCard } from "./quiz/QuestionCard";
import { QuestionPanel } from "./quiz/QuestionPanel";
import { QuizTopbar } from "./quiz/QuizTopbar";
import { SelfReviewStage } from "./quiz/SelfReviewStage";
import { useExamTimer } from "./quiz/useExamTimer";
import { usePrintMode } from "./quiz/usePrintMode";
import { ResultsView } from "./ResultsView";
import { ShortcutsDialog } from "./ShortcutsDialog";

type Stage = "intro" | "answering" | "self-review" | "results" | "flashcards";

function hasAttemptProgress(session: SessionState): boolean {
  return (
    Object.values(session.answers).some(hasResponse) ||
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
  /** Where answers are graded; defaults to the in-browser engine. */
  grader?: QuizGrader;
  /** Receives attempt events (quiz pages also dispatch them on `document`). */
  onEvent?: (event: QuizEvent) => void;
}

/**
 * Quiz runner: owns the session and the current stage (intro, answering,
 * self-review, results, flashcards), and moves focus between them. The
 * screens themselves live in `./quiz/`.
 */
export function QuizApp({
  quiz,
  layout: layoutOverride,
  showIntro = true,
  initialFeedbackMode,
  seed,
  storage,
  grader,
  onEvent,
}: QuizAppProps): JSX.Element {
  const t = useTranslate();
  const {
    session,
    questions,
    currentQuestion,
    answers,
    answeredCount,
    getResult,
    isLocked,
    isUnlocked,
    unlock,
    setAnswer,
    check,
    setFeedbackMode,
    goTo,
    finish,
    retry,
    setDeadline,
    grading,
    recordIntegrity,
  } = useQuiz({ quiz, initialFeedbackMode, seed, storage, grader, onEvent });
  const layout = layoutOverride ?? quiz.settings.layout;
  const [stage, setStage] = useState<Stage>(() => {
    if (session.status === "completed") {
      return "results";
    }
    // Integrity mode always opens on the intro, which lists what is monitored.
    const hasIntro =
      quiz.intro !== undefined ||
      quiz.settings.integrity !== undefined ||
      quiz.settings.password !== undefined;
    return hasIntro && showIntro ? "intro" : "answering";
  });
  const [reviewQuestionIds, setReviewQuestionIds] = useState<string[]>([]);
  const [flashcardOrigin, setFlashcardOrigin] = useState<Stage>("intro");
  const [printMode, setPrintMode] = usePrintMode();
  const [panelOpen, setPanelOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [pendingEntry, setPendingEntry] = useState<"start" | "resume" | "study" | undefined>(
    undefined,
  );
  const [integrityWarning, setIntegrityWarning] = useState<
    { leaves: number; leavesLeft?: number } | undefined
  >(undefined);
  const integrity = quiz.settings.integrity;
  const rootRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const panelToggleRef = useRef<HTMLButtonElement>(null);
  const printing = printMode !== "off";
  const immediate = session.feedbackMode === "immediate";
  const answering = stage === "answering";
  const paginated = layout === "paginated" && !printing;
  const questionCount = questions.length;

  const finishNow = (): void => {
    if (grading) {
      return;
    }
    void finish({ completedAt: new Date().toISOString() }).then(() => {
      setStage("results");
    });
  };

  const remaining = useExamTimer({
    session,
    timeLimit: quiz.settings.timeLimitSeconds,
    running: answering,
    setDeadline,
  });

  useIntegrityMonitor({
    settings: integrity,
    active: answering && session.status === "in-progress",
    rootRef,
    onEvent: (kind) => {
      const outcome = recordIntegrity(kind);
      if (outcome === undefined || outcome.action === "none") {
        return;
      }
      if (outcome.action === "submit") {
        // Same as running out of time: submit without the self-review stage.
        setIntegrityWarning(undefined);
        setConfirmOpen(false);
        finishNow();
        return;
      }
      setIntegrityWarning({
        leaves: outcome.state.integrity?.leaves ?? 0,
        ...(outcome.leavesLeft === undefined ? {} : { leavesLeft: outcome.leavesLeft }),
      });
    },
  });

  // Time up: auto-submit and show results.
  useEffect(() => {
    if (remaining !== 0 || !answering || session.status !== "in-progress") {
      return;
    }
    setConfirmOpen(false);
    finishNow();
  }, [remaining, answering, session.status]);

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
    const root = contentRef.current;
    if (!answering || root === null) {
      return;
    }
    if (paginated) {
      root.querySelector<HTMLElement>(".wqf-question-card")?.scrollIntoView({ block: "start" });
    }
    root.querySelector<HTMLElement>(FIRST_CONTROL)?.focus({ preventScroll: true });
  }, [answering, session.currentQuestionIndex, paginated]);

  // After checking, focus the feedback so keyboard flow continues from there.
  const checkedCount = session.checkedQuestionIds.length;
  useLayoutEffect(() => {
    if (checkedCount > 0) {
      contentRef.current
        ?.querySelector<HTMLElement>("[data-wqf-feedback]")
        ?.focus({ preventScroll: true });
    }
  }, [checkedCount]);

  const closePanel = (): void => {
    setPanelOpen(false);
  };

  const navigate = (index: number): void => {
    if (layout === "scroll") {
      const question = questions[index];
      if (question !== undefined) {
        const card = document.getElementById(`wqf-question-${question.id}`);
        card?.scrollIntoView({ block: "start" });
        card?.querySelector<HTMLElement>(FIRST_CONTROL)?.focus({ preventScroll: true });
      }
      return;
    }
    goTo(index);
  };

  const unansweredIndexes = questions.flatMap((question, index) =>
    hasResponse(answers[question.id]) ? [] : [index],
  );
  const uncheckedCount = immediate
    ? questions.filter(
        (question) => hasResponse(answers[question.id]) && getResult(question.id) === undefined,
      ).length
    : 0;

  /** Self-assessed essays go through the review stage before results. */
  const handleFinish = (): void => {
    setConfirmOpen(false);
    const needsReview = questions
      .filter((question) => {
        const answer = answers[question.id];
        return needsSelfReview(question, answer?.type === "long-answer" ? answer : undefined);
      })
      .map((question) => question.id);
    if (needsReview.length > 0) {
      // Freeze the list: confirming one rubric must not unmount the others.
      setReviewQuestionIds(needsReview);
      setStage("self-review");
      return;
    }
    finishNow();
  };

  /** Finishing asks first while anything is unanswered or unchecked. */
  const requestFinish = (): void => {
    if (unansweredIndexes.length > 0 || uncheckedCount > 0) {
      setConfirmOpen(true);
      return;
    }
    handleFinish();
  };

  // Page-wide shortcuts, for when focus is not inside a question card (whose
  // own handler runs first): Ctrl/Cmd + Enter presses the screen's main
  // action, Shift + Enter goes back, and ? lists the shortcuts.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || printing) {
        return;
      }
      const openDialog = document.querySelector<HTMLDialogElement>("dialog[open]");
      if (isHelpShortcut(event)) {
        if (openDialog === null) {
          event.preventDefault();
          setShortcutsOpen(true);
        }
        return;
      }
      if (isChoiceShortcut(event)) {
        // Digits for the one question on screen, when focus has left it.
        const card =
          openDialog === null && stage === "answering" && paginated
            ? rootRef.current?.querySelector<HTMLElement>(".wqf-question-card")
            : undefined;
        if (card != null && chooseByDigit(card, event.key)) {
          event.preventDefault();
        }
        return;
      }
      const primary = isPrimaryShortcut(event);
      if (!primary && !isPreviousShortcut(event)) {
        return;
      }
      if (openDialog !== null) {
        if (primary && pressKey(openDialog, "primary")) {
          event.preventDefault();
        }
        return;
      }
      const root = rootRef.current;
      if (root === null) {
        return;
      }
      if (stage !== "answering") {
        if (primary && pressKey(root, "primary")) {
          event.preventDefault();
        }
        return;
      }
      event.preventDefault();
      if (paginated) {
        const index = session.currentQuestionIndex;
        const card = root.querySelector<HTMLElement>(".wqf-question-card");
        if (!primary) {
          if (index > 0) {
            navigate(index - 1);
          }
        } else if (card !== null) {
          runQuestionPrimary(card, { index, questionCount, navigate, finish: requestFinish });
        }
        return;
      }
      // One long page: go to the first unanswered question, then finish.
      if (primary) {
        const unanswered = unansweredIndexes[0];
        if (unanswered === undefined) {
          requestFinish();
        } else {
          navigate(unanswered);
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  });

  const startFlashcards = (origin: Stage): void => {
    setFlashcardOrigin(origin);
    setStage("flashcards");
  };

  const runEntry = (kind: "start" | "resume" | "study"): void => {
    if (kind === "study") {
      startFlashcards("intro");
      return;
    }
    if (integrity?.fullscreen === true) requestFullscreen();
    if (kind === "resume") retry();
    setStage("answering");
  };

  const requestEntry = (kind: "start" | "resume" | "study"): void => {
    if (isUnlocked) {
      runEntry(kind);
      return;
    }
    setPendingEntry(kind);
  };

  const progressPercent =
    questionCount === 0 ? 0 : Math.round((answeredCount / questionCount) * 100);
  const answeredText = t("quiz.answered", { answered: answeredCount, total: questionCount });

  const topbar = (
    <QuizTopbar
      quiz={quiz}
      answering={answering}
      showTitle={stage !== "intro"}
      onBack={stage === "flashcards" ? () => setStage(flashcardOrigin) : undefined}
      feedbackMode={session.feedbackMode}
      onFeedbackModeChange={setFeedbackMode}
      onPrint={() => setPrintMode("dialog")}
      onShowShortcuts={() => setShortcutsOpen(true)}
      panelCount={
        paginated
          ? `${session.currentQuestionIndex + 1} / ${questionCount}`
          : `${answeredCount} / ${questionCount}`
      }
      panelLabel={
        paginated
          ? t("quiz.position", { current: session.currentQuestionIndex + 1, total: questionCount })
          : answeredText
      }
      panelOpen={panelOpen}
      panelToggleRef={panelToggleRef}
      onTogglePanel={() => setPanelOpen(!panelOpen)}
      remaining={remaining}
      progressPercent={progressPercent}
    />
  );

  const card = (
    question: CompiledQuestion,
    index: number,
    options: { reviewMode?: boolean; paginate?: boolean } = {},
  ): JSX.Element => (
    <QuestionCard
      key={question.id}
      quiz={quiz}
      question={question}
      index={index}
      answer={answers[question.id]}
      result={getResult(question.id)}
      locked={isLocked(question.id)}
      immediate={immediate}
      printing={printing}
      optionSeed={
        quiz.settings.shuffleOptions ? `${session.seed}:${question.id}:options` : undefined
      }
      reviewMode={options.reviewMode}
      onAnswer={(answer) => setAnswer(question.id, answer)}
      onCheck={(answer) => check(question.id, answer)}
      onKeyDown={(event) =>
        handleQuestionKeyDown(
          event,
          options.reviewMode === true
            ? undefined
            : { index, questionCount, navigate, finish: requestFinish },
        )
      }
      actions={
        options.paginate === true
          ? (canCheck) => (
              <Pagination
                index={index}
                questionCount={questionCount}
                canCheck={canCheck}
                onNavigate={navigate}
                onFinish={requestFinish}
              />
            )
          : undefined
      }
    />
  );

  let body: JSX.Element;
  if (stage === "intro") {
    body = (
      <IntroStage
        quiz={quiz}
        questionCount={questionCount}
        canResume={hasAttemptProgress(session)}
        onStart={() => requestEntry("start")}
        onStartOver={() => requestEntry("resume")}
        // Flashcards show the answers, so integrity mode offers them only afterwards.
        onStudy={integrity === undefined ? () => requestEntry("study") : undefined}
      />
    );
  } else if (stage === "flashcards") {
    body = <FlashcardApp quiz={quiz} onExit={() => setStage(flashcardOrigin)} />;
  } else if (stage === "results") {
    body = (
      <ResultsView
        quiz={quiz}
        session={session}
        onRetry={() => {
          retry();
          setStage("answering");
        }}
        onStudy={() => startFlashcards("results")}
      />
    );
  } else if (stage === "self-review") {
    body = (
      <SelfReviewStage
        allReviewed={reviewQuestionIds.every((questionId) => {
          const answer = answers[questionId];
          return answer?.type === "long-answer" && answer.selfAssessment !== undefined;
        })}
        onFinalize={finishNow}
      >
        {reviewQuestionIds.map((questionId) => {
          const index = questions.findIndex((question) => question.id === questionId);
          const question = questions[index];
          return question === undefined ? null : card(question, index, { reviewMode: true });
        })}
      </SelfReviewStage>
    );
  } else {
    body = (
      <>
        <div class="wqf-workspace">
          <main id="wqf-main" class="wqf-content" ref={contentRef}>
            {paginated ? (
              currentQuestion !== undefined &&
              card(currentQuestion, session.currentQuestionIndex, { paginate: true })
            ) : (
              <>
                <div class="wqf-question-list">
                  {questions.map((question, index) => card(question, index))}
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
            )}
          </main>
          <QuestionPanel
            questions={questions}
            isAnswered={(questionId) => hasResponse(answers[questionId])}
            getResult={getResult}
            currentIndex={paginated ? session.currentQuestionIndex : undefined}
            open={panelOpen}
            answeredText={answeredText}
            progressPercent={progressPercent}
            onNavigate={(index) => {
              setPanelOpen(false);
              if (panelOpen) {
                requestAnimationFrame(() => navigate(index));
              } else {
                navigate(index);
              }
            }}
            onClose={closePanel}
          />
        </div>
        {confirmOpen && (
          <FinishDialog
            unansweredIndexes={unansweredIndexes}
            uncheckedCount={uncheckedCount}
            onGoTo={(index) => {
              setConfirmOpen(false);
              navigate(index);
            }}
            onCancel={() => setConfirmOpen(false)}
            onFinish={handleFinish}
          />
        )}
        {integrityWarning !== undefined && (
          <IntegrityWarning
            leaves={integrityWarning.leaves}
            {...(integrityWarning.leavesLeft === undefined
              ? {}
              : { leavesLeft: integrityWarning.leavesLeft })}
            fullscreen={integrity?.fullscreen === true}
            onReturn={() => {
              if (integrity?.fullscreen === true) {
                requestFullscreen();
              }
              setIntegrityWarning(undefined);
            }}
          />
        )}
      </>
    );
  }

  return (
    <ContentLangContext.Provider value={quiz.lang}>
      <div class="wqf-root wqf-root--quiz" ref={rootRef}>
        {topbar}
        {body}
        {pendingEntry !== undefined && (
          <PasswordDialog
            message={quiz.settings.password?.message}
            onCancel={() => setPendingEntry(undefined)}
            onSubmit={async (candidate) => {
              const ok = await unlock(candidate);
              if (ok) {
                const entry = pendingEntry;
                setPendingEntry(undefined);
                runEntry(entry);
              }
              return ok;
            }}
          />
        )}
        {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      </div>
    </ContentLangContext.Provider>
  );
}
