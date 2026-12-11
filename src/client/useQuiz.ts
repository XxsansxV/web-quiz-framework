import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import {
  checkQuestion,
  completeSession,
  createSession,
  getQuestionResult,
  gradeSession,
  restartSession,
  sessionQuestions,
  setAnswer,
  setCurrentQuestionIndex,
  setDeadline,
  setFeedbackMode as setSessionFeedbackMode,
  type Answer,
  type AttemptSummary,
  type GradeResult,
  type SessionScore,
  type SessionState,
} from "../engine";
import type { CompiledQuestion, CompiledQuiz, FeedbackMode } from "../schema";
import {
  computeContentHash,
  loadFeedbackMode,
  loadProgress,
  progressKey,
  saveProgress,
  type StorageLike,
} from "./storage";

export interface UseQuizOptions {
  /** Compiled quiz payload (from `compileQuiz` or the generated page data). */
  quiz: CompiledQuiz;
  /** Storage adapter; defaults to `localStorage` when available. */
  storage?: StorageLike;
  /** Set to false for stateless/embedded use. Defaults to true. */
  persist?: boolean;
  /** Overrides the localStorage key (use distinct keys for multiple instances). */
  storageKey?: string;
  /** Pool-selection seed; a random one is generated per attempt by default. */
  seed?: string;
  /** Feedback mode for a fresh attempt (defaults to the saved preference). */
  initialFeedbackMode?: FeedbackMode;
}

/** Headless quiz state and actions, built on the pure engine. */
export interface UseQuizResult {
  quiz: CompiledQuiz;
  session: SessionState;
  /** Questions presented in this attempt (pool sampling applied). */
  questions: CompiledQuestion[];
  currentQuestion: CompiledQuestion | undefined;
  currentIndex: number;
  feedbackMode: FeedbackMode;
  answers: Record<string, Answer>;
  answeredCount: number;
  /** Aggregate over every presented question (unchecked ones count as zero). */
  score: SessionScore;
  isComplete: boolean;
  /** Per-question grade, or `undefined` until that question is checked. */
  getResult: (questionId: string) => GradeResult | undefined;
  /** Whether a grade exists yet (`getResult(id) !== undefined`). */
  hasResult: (questionId: string) => boolean;
  /** Whether a question has been checked (and is therefore locked). */
  isLocked: (questionId: string) => boolean;
  setAnswer: (questionId: string, answer: Answer) => void;
  /**
   * Grades and locks a question. Pass `answer` to record it in the same step
   * (for example an ordering question checked in its shown order).
   */
  check: (questionId: string, answer?: Answer) => GradeResult;
  setFeedbackMode: (mode: FeedbackMode) => void;
  goTo: (index: number) => void;
  next: () => void;
  previous: () => void;
  finish: (options?: { completedAt?: string }) => AttemptSummary;
  retry: (seed?: string) => void;
  setDeadline: (deadlineAt: number | undefined) => void;
}

function attemptSeed(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Embeddable quiz state machine: pools, answers, checking, feedback mode,
 * navigation, scoring, completion, retry, and optional persistence.
 */
export function useQuiz({
  quiz,
  storage,
  persist = true,
  storageKey,
  seed,
  initialFeedbackMode,
}: UseQuizOptions): UseQuizResult {
  const contentHash = useMemo(() => computeContentHash(quiz), [quiz]);
  const progressStorageKey = storageKey ?? progressKey(quiz.slug);
  const [session, setSession] = useState<SessionState>(() => {
    const restored = persist
      ? loadProgress(quiz.slug, quiz, contentHash, storage, progressStorageKey)
      : undefined;
    return (
      restored ??
      createSession(quiz, {
        contentHash,
        feedbackMode: initialFeedbackMode ?? loadFeedbackMode(storage),
        seed: seed ?? attemptSeed(),
      })
    );
  });

  useEffect(() => {
    if (persist) {
      saveProgress(session, storage, progressStorageKey);
    }
  }, [session, persist, storage, progressStorageKey]);

  const questions = useMemo(() => sessionQuestions(session, quiz), [session, quiz]);
  const score = useMemo(() => gradeSession(session, quiz), [session, quiz]);

  const answer = useCallback((questionId: string, value: Answer): void => {
    setSession((state) => setAnswer(state, questionId, value));
  }, []);

  const check = useCallback(
    (questionId: string, value?: Answer): GradeResult => {
      const base = value === undefined ? session : setAnswer(session, questionId, value);
      const outcome = checkQuestion(base, quiz, questionId);
      setSession(outcome.state);
      return outcome.result;
    },
    [session, quiz],
  );

  const changeFeedbackMode = useCallback((mode: FeedbackMode): void => {
    setSession((state) => setSessionFeedbackMode(state, mode));
  }, []);

  const goTo = useCallback(
    (index: number): void => {
      setSession((state) => setCurrentQuestionIndex(state, index, quiz));
    },
    [quiz],
  );

  const next = useCallback((): void => {
    setSession((state) => setCurrentQuestionIndex(state, state.currentQuestionIndex + 1, quiz));
  }, [quiz]);

  const previous = useCallback((): void => {
    setSession((state) => setCurrentQuestionIndex(state, state.currentQuestionIndex - 1, quiz));
  }, [quiz]);

  const finish = useCallback(
    (options: { completedAt?: string } = {}): AttemptSummary => {
      const outcome = completeSession(session, quiz, options);
      setSession(outcome.state);
      return outcome.summary;
    },
    [session, quiz],
  );

  const retry = useCallback(
    (nextSeed?: string): void => {
      const resolvedSeed = nextSeed ?? attemptSeed();
      setSession((state) => restartSession(state, quiz, resolvedSeed));
    },
    [quiz],
  );

  const updateDeadline = useCallback((deadlineAt: number | undefined): void => {
    setSession((state) => setDeadline(state, deadlineAt));
  }, []);

  const getResult = useCallback(
    (questionId: string): GradeResult | undefined => getQuestionResult(session, quiz, questionId),
    [session, quiz],
  );

  const hasResult = useCallback(
    (questionId: string): boolean => getQuestionResult(session, quiz, questionId) !== undefined,
    [session, quiz],
  );

  const isLocked = useCallback(
    (questionId: string): boolean => session.checkedQuestionIds.includes(questionId),
    [session.checkedQuestionIds],
  );

  return {
    quiz,
    session,
    questions,
    currentQuestion: questions[session.currentQuestionIndex],
    currentIndex: session.currentQuestionIndex,
    feedbackMode: session.feedbackMode,
    answers: session.answers,
    answeredCount: questions.filter((question) => session.answers[question.id] !== undefined)
      .length,
    score,
    isComplete: session.status === "completed",
    getResult,
    hasResult,
    isLocked,
    setAnswer: answer,
    check,
    setFeedbackMode: changeFeedbackMode,
    goTo,
    next,
    previous,
    finish,
    retry,
    setDeadline: updateDeadline,
  };
}
