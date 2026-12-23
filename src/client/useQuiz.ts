import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  createSession,
  getQuestionResult,
  hasResponse,
  recordResult,
  recordSubmission,
  restartSession,
  sessionScore,
  sessionQuestions,
  setAnswer,
  setCurrentQuestionIndex,
  setDeadline,
  setFeedbackMode as setSessionFeedbackMode,
  recordIntegrityEvent,
  type IntegrityEventKind,
  type IntegrityOutcome,
  withLocalResults,
  type Answer,
  type AttemptSummary,
  type GradeResult,
  type SessionScore,
  type SessionState,
} from "../engine";
import type { CompiledQuestion, CompiledQuiz, FeedbackMode } from "../schema";
import { attemptStartEvent, type QuizEvent } from "./events";
import { createLocalPasswordVerifier, type PasswordVerifier } from "./password";
import { createLocalGrader, type QuizGrader } from "./grader";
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
  /** Where the quiz password is checked, defaults to the in-browser verifier. */
  passwordVerifier?: PasswordVerifier;
  /** Where answers are graded; defaults to the in-browser engine. */
  grader?: QuizGrader;
  /** Called for each attempt event (also dispatched on `document` by quiz pages). */
  onEvent?: (event: QuizEvent) => void;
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
  /** Score from the grades received so far (ungraded questions count as unanswered). */
  score: SessionScore;
  isComplete: boolean;
  /** Per-question grade, or `undefined` until that question is checked. */
  getResult: (questionId: string) => GradeResult | undefined;
  /** Whether a grade exists yet (`getResult(id) !== undefined`). */
  hasResult: (questionId: string) => boolean;
  /** Whether a question has been checked (and is therefore locked). */
  isLocked: (questionId: string) => boolean;
  /** Whether the quiz password has been accepted (always true without one) */
  isUnlocked: boolean;
  /** Check a candidate password, resolves true when it opens the quiz. */
  unlock: (candidate: string) => Promise<boolean>;
  setAnswer: (questionId: string, answer: Answer) => void;
  /**
   * Grades and locks a question. Pass `answer` to record it in the same step
   * (for example an ordering question checked in its shown order).
   */
  check: (questionId: string, answer?: Answer) => Promise<GradeResult>;
  /** True while a check or submission is waiting for the grader. */
  grading: boolean;
  setFeedbackMode: (mode: FeedbackMode) => void;
  goTo: (index: number) => void;
  next: () => void;
  previous: () => void;
  finish: (options?: { completedAt?: string }) => Promise<AttemptSummary>;
  retry: (seed?: string) => void;
  setDeadline: (deadlineAt: number | undefined) => void;
  /**
   * Records an integrity event (`settings.integrity`) and returns what the UI
   * should do: nothing, warn, or submit.
   */
  recordIntegrity: (kind: IntegrityEventKind) => IntegrityOutcome | undefined;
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
  passwordVerifier: customPasswordVerifier,
  grader: customGrader,
  onEvent,
}: UseQuizOptions): UseQuizResult {
  const contentHash = useMemo(() => computeContentHash(quiz), [quiz]);
  const passwordVerifier = useMemo(
    () => customPasswordVerifier ?? createLocalPasswordVerifier(quiz),
    [customPasswordVerifier, quiz],
  );
  const [unlocked, setUnlocked] = useState(() => quiz.settings.password === undefined);
  const grader = useMemo(() => customGrader ?? createLocalGrader(quiz), [customGrader, quiz]);
  const [grading, setGrading] = useState(false);
  const eventRef = useRef(onEvent);
  eventRef.current = onEvent;
  const emit = useCallback((event: QuizEvent): void => {
    eventRef.current?.(event);
  }, []);
  const progressStorageKey = storageKey ?? progressKey(quiz.slug);
  const [session, setSession] = useState<SessionState>(() => {
    const loaded = persist
      ? loadProgress(quiz.slug, quiz, contentHash, storage, progressStorageKey)
      : undefined;
    // Snapshots saved before grades were stored get them from the local engine.
    const restored =
      loaded !== undefined && (customGrader?.local ?? true)
        ? withLocalResults(loaded, quiz)
        : loaded;
    return (
      restored ??
      createSession(quiz, {
        contentHash,
        feedbackMode: initialFeedbackMode ?? loadFeedbackMode(storage),
        seed: seed ?? attemptSeed(),
      })
    );
  });

  // DOM listeners (integrity events) and auto-submit run between renders:
  // they read the latest session from this ref.
  const sessionRef = useRef(session);
  sessionRef.current = session;

  useEffect(() => {
    if (persist) {
      saveProgress(session, storage, progressStorageKey);
    }
  }, [session, persist, storage, progressStorageKey]);

  const questions = useMemo(() => sessionQuestions(session, quiz), [session, quiz]);
  const score = useMemo(() => sessionScore(session, quiz), [session, quiz]);

  // The first render of an in-progress attempt announces its start.
  const started = useRef(false);
  useEffect(() => {
    if (!started.current && session.status === "in-progress") {
      started.current = true;
      emit(attemptStartEvent(quiz, session));
    }
  }, [emit, quiz, session]);

  const answer = useCallback((questionId: string, value: Answer): void => {
    setSession((state) => setAnswer(state, questionId, value));
  }, []);

  const check = useCallback(
    async (questionId: string, value?: Answer): Promise<GradeResult> => {
      const base = value === undefined ? session : setAnswer(session, questionId, value);
      setSession(base);
      setGrading(true);
      try {
        const result = await grader.check(base, questionId);
        setSession((state) => recordResult(state, result));
        emit({ type: "answer-checked", quiz: quiz.slug, result });
        return result;
      } finally {
        setGrading(false);
      }
    },
    [session, grader, emit, quiz.slug],
  );

  const unlock = useCallback(
    async (candidate: string): Promise<boolean> => {
      if (quiz.settings.password === undefined || unlocked) {
        return true;
      }
      const ok = await passwordVerifier.verify(candidate);
      if (ok) {
        setUnlocked(true);
      }
      return ok;
    },
    [quiz, unlocked, passwordVerifier],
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
    async (options: { completedAt?: string } = {}): Promise<AttemptSummary> => {
      setGrading(true);
      try {
        const current = sessionRef.current;
        const graded = await grader.submit(current);
        const outcome = recordSubmission(current, graded, options);
        setSession(outcome.state);
        emit({
          type: "attempt-finish",
          quiz: quiz.slug,
          summary: outcome.summary,
          results: graded.results,
          ...(outcome.state.integrity === undefined ? {} : { integrity: outcome.state.integrity }),
        });
        return outcome.summary;
      } finally {
        setGrading(false);
      }
    },
    [grader, emit, quiz.slug],
  );

  const retry = useCallback(
    (nextSeed?: string): void => {
      const resolvedSeed = nextSeed ?? attemptSeed();
      started.current = false;
      setSession((state) => restartSession(state, quiz, resolvedSeed));
    },
    [quiz],
  );

  const recordIntegrity = useCallback(
    (kind: IntegrityEventKind): IntegrityOutcome | undefined => {
      const settings = quiz.settings.integrity;
      if (settings === undefined) {
        return undefined;
      }
      const current = sessionRef.current;
      const questionId = sessionQuestions(current, quiz)[current.currentQuestionIndex]?.id;
      const event = { kind, at: Date.now(), ...(questionId === undefined ? {} : { questionId }) };
      const outcome = recordIntegrityEvent(current, event, settings);
      sessionRef.current = outcome.state;
      setSession(outcome.state);
      emit({ type: "integrity", quiz: quiz.slug, event, action: outcome.action });
      return outcome;
    },
    [quiz, emit],
  );

  const updateDeadline = useCallback((deadlineAt: number | undefined): void => {
    setSession((state) => setDeadline(state, deadlineAt));
  }, []);

  const getResult = useCallback(
    (questionId: string): GradeResult | undefined => getQuestionResult(session, questionId),
    [session],
  );

  const hasResult = useCallback(
    (questionId: string): boolean => getQuestionResult(session, questionId) !== undefined,
    [session],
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
    answeredCount: questions.filter((question) => hasResponse(session.answers[question.id])).length,
    score,
    isComplete: session.status === "completed",
    getResult,
    hasResult,
    isLocked,
    isUnlocked: unlocked,
    unlock,
    setAnswer: answer,
    check,
    grading,
    setFeedbackMode: changeFeedbackMode,
    goTo,
    next,
    previous,
    finish,
    retry,
    setDeadline: updateDeadline,
    recordIntegrity,
  };
}
