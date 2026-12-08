import type { JSX, TargetedKeyboardEvent } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  checkQuestion,
  completeSession,
  createSession,
  getQuestionResult,
  gradeSession,
  restartSession,
  setAnswer,
  setCurrentQuestionIndex,
  setFeedbackMode,
  type Answer,
  type SessionState,
} from "../../engine";
import type { CompiledQuiz } from "../../schema";
import { computeContentHash, loadFeedbackMode, loadProgress, saveProgress } from "../storage";
import { HintToggle } from "./HintToggle";
import { QuestionFeedback } from "./QuestionFeedback";
import { QuestionView } from "./questions";
import { RichContent } from "./RichContent";
import { ResultsView } from "./ResultsView";
import { SettingsMenu } from "./SettingsMenu";

type Stage = "intro" | "answering" | "self-review" | "results";

export interface QuizAppProps {
  quiz: CompiledQuiz;
}

/** Quiz runner: intro page, focused workspace with side navigator, results. */
export function QuizApp({ quiz }: QuizAppProps): JSX.Element {
  const contentHash = useMemo(() => computeContentHash(quiz), [quiz]);
  const [session, setSession] = useState<SessionState>(() => {
    const restored = loadProgress(quiz.slug, quiz, contentHash);
    return restored ?? createSession(quiz, { contentHash, feedbackMode: loadFeedbackMode() });
  });
  const [stage, setStage] = useState<Stage>(() => {
    if (session.status === "completed") {
      return "results";
    }
    const hasProgress =
      Object.keys(session.answers).length > 0 || session.checkedQuestionIds.length > 0;
    return quiz.intro !== undefined && !hasProgress ? "intro" : "answering";
  });
  const [reviewQuestionIds, setReviewQuestionIds] = useState<string[]>([]);
  const contentRef = useRef<HTMLElement>(null);

  useEffect(() => {
    saveProgress(session);
  }, [session]);

  // Ready the keyboard for answering whenever a new question is shown.
  useLayoutEffect(() => {
    if (stage !== "answering") {
      return;
    }
    const root = contentRef.current;
    if (root === null) {
      return;
    }
    root
      .querySelector<HTMLElement>(
        "[data-wqf-nav]:not([disabled]), .wqf-text-input, .wqf-textarea, .wqf-select, .wqf-ordering__button:not([disabled])",
      )
      ?.focus({ preventScroll: true });
  }, [stage, session.currentQuestionIndex]);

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

  const questionCount = quiz.questions.length;
  const currentQuestion = quiz.questions[session.currentQuestionIndex];
  const answeredCount = Object.keys(session.answers).length;
  const progressPercent =
    questionCount === 0 ? 0 : Math.round((answeredCount / questionCount) * 100);

  const handleAnswer = (questionId: string, answer: Answer): void => {
    setSession((state) => setAnswer(state, questionId, answer));
  };
  const handleCheck = (questionId: string): void => {
    setSession((state) => checkQuestion(state, quiz, questionId).state);
  };
  const handleNavigate = (index: number): void => {
    if (quiz.settings.layout === "scroll") {
      const question = quiz.questions[index];
      if (question !== undefined) {
        document
          .getElementById(`wqf-question-${question.id}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    setSession((state) => setCurrentQuestionIndex(state, index, quiz));
  };
  const finalize = (state: SessionState): SessionState =>
    completeSession(state, quiz, { completedAt: new Date().toISOString() }).state;

  const handleFinish = (): void => {
    const score = gradeSession(session, quiz);
    const needsReview = score.results
      .filter((result) => result.status === "needs-self-review")
      .map((result) => result.questionId);
    if (needsReview.length > 0) {
      // Freeze the list: confirming one rubric must not unmount the others.
      setReviewQuestionIds(needsReview);
      setStage("self-review");
      return;
    }
    setSession(finalize(session));
    setStage("results");
  };

  const handleRetry = (): void => {
    setSession((state) => restartSession(state, quiz));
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
        aria-label="Exit quiz"
        title="Exit quiz"
      >
        <span aria-hidden="true">✕</span>
        <span class="wqf-icon-button__label">Exit</span>
      </a>
      <h1 class="wqf-topbar__title">{quiz.title}</h1>
      <SettingsMenu
        feedbackMode={session.feedbackMode}
        onFeedbackModeChange={(mode) => {
          setSession((state) => setFeedbackMode(state, mode));
        }}
        allowFeedbackModeToggle={quiz.settings.allowFeedbackModeToggle}
      />
    </header>
  );

  const renderQuestion = (
    question: (typeof quiz.questions)[number],
    index: number,
    options: { reviewMode?: boolean } = {},
  ): JSX.Element => {
    const result = getQuestionResult(session, quiz, question.id);
    const locked = session.checkedQuestionIds.includes(question.id);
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
            Question {index + 1}
            {question.title === undefined ? "" : `: ${question.title}`}
          </h2>
        </header>
        <QuestionView
          question={question}
          answer={session.answers[question.id]}
          onChange={(answer) => {
            handleAnswer(question.id, answer);
          }}
          result={result}
          disabled={locked}
          showCorrectAnswer={quiz.settings.showCorrectAnswer}
          onCheck={canCheck ? () => handleCheck(question.id) : undefined}
          seed={quiz.slug}
          reviewMode={options.reviewMode}
        />
        {question.type !== "long-answer" && canCheck && (
          <button
            type="button"
            class="wqf-button"
            disabled={session.answers[question.id] === undefined}
            onClick={() => handleCheck(question.id)}
          >
            Check answer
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
              {questionCount} {questionCount === 1 ? "question" : "questions"}
            </li>
            {quiz.estimatedMinutes !== undefined && <li>~{quiz.estimatedMinutes} min</li>}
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
            Start test
          </button>
        </main>
      </div>
    );
  }

  if (stage === "results") {
    return (
      <div class="wqf-root wqf-root--quiz">
        {topbar}
        <ResultsView quiz={quiz} session={session} onRetry={handleRetry} />
      </div>
    );
  }

  if (stage === "self-review") {
    const allReviewed = reviewQuestionIds.every((questionId) => {
      const answer = session.answers[questionId];
      return answer?.type === "long-answer" && answer.selfAssessment !== undefined;
    });
    return (
      <div class="wqf-root wqf-root--quiz">
        {topbar}
        <main class="wqf-content">
          <section class="wqf-self-review" aria-labelledby="wqf-self-review-title">
            <h2 id="wqf-self-review-title">Self-assessment review</h2>
            <p>
              Review your written answers against the sample answers and confirm your score before
              the final results are calculated.
            </p>
            {reviewQuestionIds.map((questionId) => {
              const index = quiz.questions.findIndex((question) => question.id === questionId);
              const question = quiz.questions[index];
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
                setSession(finalize(session));
                setStage("results");
              }}
            >
              Finalize score
            </button>
          </section>
        </main>
      </div>
    );
  }

  const navigator = (
    <nav class="wqf-navigator" aria-label="Question navigator">
      {quiz.questions.map((question, index) => {
        const result = getQuestionResult(session, quiz, question.id);
        const answered = session.answers[question.id] !== undefined;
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
            <span class="wqf-visually-hidden"> {state.replace("-", " ")}</span>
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
          {quiz.settings.layout === "scroll" ? (
            <div class="wqf-question-list">
              {quiz.questions.map((question, index) => renderQuestion(question, index))}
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
                    Previous
                  </button>
                  <button
                    type="button"
                    class="wqf-button wqf-button--primary"
                    disabled={session.currentQuestionIndex >= questionCount - 1}
                    onClick={() => handleNavigate(session.currentQuestionIndex + 1)}
                  >
                    Next question
                  </button>
                </div>
              </div>
            )
          )}
        </main>

        <aside class="wqf-sidebar" aria-label="Quiz progress">
          {navigator}
          <div class="wqf-sidebar__progress">
            <div class="wqf-progress" aria-hidden="true">
              <div class="wqf-progress__bar" style={{ width: `${progressPercent}%` }} />
            </div>
            <p class="wqf-progress__label">
              {answeredCount} of {questionCount} answered
            </p>
          </div>
          <button
            type="button"
            class="wqf-button wqf-button--primary wqf-button--block"
            onClick={handleFinish}
          >
            {session.feedbackMode === "immediate" ? "Finish & view results" : "Submit quiz"}
          </button>
        </aside>
      </div>
    </div>
  );
}
