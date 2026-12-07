import type { JSX } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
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
import { computeContentHash, loadProgress, saveProgress } from "../storage";
import { ColorSchemeToggle } from "./ColorSchemeToggle";
import { HintToggle } from "./HintToggle";
import { QuestionFeedback } from "./QuestionFeedback";
import { QuestionView } from "./questions";
import { RichContent } from "./RichContent";
import { ResultsView } from "./ResultsView";

type Stage = "answering" | "self-review" | "results";

export interface QuizAppProps {
  quiz: CompiledQuiz;
}

/** Quiz runner: paginated/scroll layouts, immediate/deferred modes, results. */
export function QuizApp({ quiz }: QuizAppProps): JSX.Element {
  const contentHash = useMemo(() => computeContentHash(quiz), [quiz]);
  const [session, setSession] = useState<SessionState>(() => {
    const restored = loadProgress(quiz.slug, quiz, contentHash);
    return restored ?? createSession(quiz, { contentHash });
  });
  const [stage, setStage] = useState<Stage>(() =>
    session.status === "completed" ? "results" : "answering",
  );
  const [reviewQuestionIds, setReviewQuestionIds] = useState<string[]>([]);

  useEffect(() => {
    saveProgress(session);
  }, [session]);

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
      <article class="wqf-question-card" key={question.id} aria-labelledby={`wqf-q-${index}`}>
        <header class="wqf-question-card__header">
          <span class="wqf-question-card__counter">
            Question {index + 1} of {questionCount}
          </span>
          <h2 id={`wqf-q-${index}`} class="wqf-question-card__title">
            {question.title ?? `Question ${index + 1}`}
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

  if (stage === "results") {
    return (
      <div class="wqf-root wqf-root--results">
        <ColorSchemeToggle />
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
      <div class="wqf-root wqf-root--self-review">
        <header class="wqf-header">
          <a href="../../index.html" class="wqf-header__back">
            ← All quizzes
          </a>
          <h1 class="wqf-header__title">{quiz.title}</h1>
          <ColorSchemeToggle />
        </header>
        <main class="wqf-main">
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
              class="wqf-button"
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
      <header class="wqf-header">
        <a href="../../index.html" class="wqf-header__back">
          ← All quizzes
        </a>
        <div class="wqf-header__meta">
          <h1 class="wqf-header__title">{quiz.title}</h1>
          {quiz.description !== "" && <p class="wqf-header__description">{quiz.description}</p>}
        </div>
        <div class="wqf-header__actions">
          {quiz.settings.allowFeedbackModeToggle && (
            <div class="wqf-mode-toggle" role="group" aria-label="Feedback mode">
              <button
                type="button"
                aria-pressed={session.feedbackMode === "immediate"}
                onClick={() => {
                  setSession((state) => setFeedbackMode(state, "immediate"));
                }}
              >
                Immediate
              </button>
              <button
                type="button"
                aria-pressed={session.feedbackMode === "deferred"}
                onClick={() => {
                  setSession((state) => setFeedbackMode(state, "deferred"));
                }}
              >
                Deferred
              </button>
            </div>
          )}
          <ColorSchemeToggle />
        </div>
      </header>

      <div class="wqf-progress" aria-hidden="true">
        <div class="wqf-progress__bar" style={{ width: `${progressPercent}%` }} />
      </div>
      <p class="wqf-progress__label">
        {answeredCount} of {questionCount} answered
      </p>

      <main class="wqf-main">
        {quiz.intro !== undefined && (
          <aside class="wqf-intro">
            <RichContent html={quiz.intro} />
          </aside>
        )}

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
                  class="wqf-button wqf-button--secondary"
                  disabled={session.currentQuestionIndex >= questionCount - 1}
                  onClick={() => handleNavigate(session.currentQuestionIndex + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )
        )}

        {quiz.settings.layout === "paginated" && navigator}

        <div class="wqf-finish">
          <button type="button" class="wqf-button wqf-button--primary" onClick={handleFinish}>
            {session.feedbackMode === "immediate" ? "Finish & view results" : "Submit quiz"}
          </button>
        </div>
      </main>
    </div>
  );
}
