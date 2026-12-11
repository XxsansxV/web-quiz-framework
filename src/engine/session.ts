import {
  resolveQuizSlug,
  type FeedbackMode,
  type QuizDocument,
  type QuestionType,
} from "../schema";
import {
  gradeQuestion,
  roundScore,
  type Answer,
  type GradeResult,
  type LongAnswerSelfAssessment,
} from "./grading";
import { selectPoolQuestionIds, shuffleQuestions } from "./shuffle";

export const SESSION_VERSION = 1 as const;

export type SessionStatus = "in-progress" | "completed";

/** Result of one completed attempt. */
export interface AttemptSummary {
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  completedAt?: string;
}

/** Serializable session snapshot (persisted to localStorage in the browser). */
export interface SessionState {
  version: typeof SESSION_VERSION;
  quizSlug: string;
  contentHash: string;
  feedbackMode: FeedbackMode;
  currentQuestionIndex: number;
  status: SessionStatus;
  answers: Record<string, Answer>;
  checkedQuestionIds: string[];
  /** Seed used to draw pool questions for this attempt. */
  seed: string;
  /**
   * Questions presented in this attempt, in presentation order (pool sampling
   * and `settings.shuffleQuestions` applied).
   */
  selectedQuestionIds: string[];
  /** Epoch milliseconds when the exam countdown ends (exam mode). */
  deadlineAt?: number;
  lastAttempt?: AttemptSummary;
  bestScore?: AttemptSummary;
}

export interface CreateSessionOptions {
  contentHash: string;
  feedbackMode?: FeedbackMode;
  /** Seed for pool sampling; pass a fresh value for each attempt. */
  seed?: string;
}

/**
 * Picks the questions for one attempt and their order: pools are sampled, then
 * the result is shuffled when `settings.shuffleQuestions` is on.
 */
function attemptQuestionIds(quiz: QuizDocument, seed: string): string[] {
  const ids = selectPoolQuestionIds(quiz.questions, quiz.settings.pools, seed);
  return quiz.settings.shuffleQuestions ? shuffleQuestions(ids, `${seed}:questions`) : ids;
}

/** Starts a fresh attempt for a quiz. */
export function createSession(quiz: QuizDocument, options: CreateSessionOptions): SessionState {
  const seed = options.seed ?? "";
  return {
    version: SESSION_VERSION,
    quizSlug: resolveQuizSlug(quiz),
    contentHash: options.contentHash,
    feedbackMode: options.feedbackMode ?? quiz.settings.defaultFeedbackMode,
    currentQuestionIndex: 0,
    status: "in-progress",
    answers: {},
    checkedQuestionIds: [],
    seed,
    selectedQuestionIds: attemptQuestionIds(quiz, seed),
  };
}

/** Questions presented in this attempt, in presentation order. */
export function sessionQuestions<T extends { id: string }>(
  state: SessionState,
  quiz: { questions: readonly T[] },
): T[] {
  if (state.selectedQuestionIds.length === 0) {
    return [...quiz.questions];
  }
  const byId = new Map(quiz.questions.map((question) => [question.id, question]));
  const presented: T[] = [];
  for (const questionId of new Set(state.selectedQuestionIds)) {
    const question = byId.get(questionId);
    if (question !== undefined) {
      presented.push(question);
    }
  }
  return presented;
}

/** Switches feedback mode without touching draft answers or checked results. */
export function setFeedbackMode(state: SessionState, mode: FeedbackMode): SessionState {
  return { ...state, feedbackMode: mode };
}

/** Moves the paginated cursor, clamped to the quiz bounds. */
export function setCurrentQuestionIndex(
  state: SessionState,
  index: number,
  quiz: QuizDocument,
): SessionState {
  const maxIndex = Math.max(sessionQuestions(state, quiz).length - 1, 0);
  const clamped = Math.min(Math.max(Math.trunc(index), 0), maxIndex);
  return { ...state, currentQuestionIndex: clamped };
}

/** Starts (or clears) the exam countdown. `deadlineAt` is epoch milliseconds. */
export function setDeadline(state: SessionState, deadlineAt: number | undefined): SessionState {
  if (deadlineAt === undefined) {
    const { deadlineAt: _removed, ...rest } = state;
    return rest;
  }
  return { ...state, deadlineAt };
}

/** Whole seconds left on the countdown, or `undefined` when untimed. */
export function remainingSeconds(state: SessionState, now: number): number | undefined {
  if (state.deadlineAt === undefined) {
    return undefined;
  }
  return Math.max(0, Math.ceil((state.deadlineAt - now) / 1000));
}

/** A checked question is locked; its answer can no longer change in this attempt. */
export function isQuestionLocked(state: SessionState, questionId: string): boolean {
  return state.checkedQuestionIds.includes(questionId);
}

/** Records a draft answer. Locked (already checked) questions are left untouched. */
export function setAnswer(state: SessionState, questionId: string, answer: Answer): SessionState {
  if (isQuestionLocked(state, questionId)) {
    return state;
  }
  return { ...state, answers: { ...state.answers, [questionId]: answer } };
}

export interface CheckOutcome {
  state: SessionState;
  result: GradeResult;
}

function findQuestion(quiz: QuizDocument, questionId: string) {
  const question = quiz.questions.find((candidate) => candidate.id === questionId);
  if (question === undefined) {
    throw new Error(`Unknown question id: ${questionId}`);
  }
  return question;
}

/** Grades one question immediately and locks it (immediate feedback mode). */
export function checkQuestion(
  state: SessionState,
  quiz: QuizDocument,
  questionId: string,
): CheckOutcome {
  const question = findQuestion(quiz, questionId);
  const result = gradeQuestion(question, state.answers[questionId]);
  if (isQuestionLocked(state, questionId)) {
    return { state, result };
  }
  return {
    state: { ...state, checkedQuestionIds: [...state.checkedQuestionIds, questionId] },
    result,
  };
}

/** Result for a checked question, or `undefined` while it is still unchecked. */
export function getQuestionResult(
  state: SessionState,
  quiz: QuizDocument,
  questionId: string,
): GradeResult | undefined {
  if (!isQuestionLocked(state, questionId)) {
    return undefined;
  }
  const question = findQuestion(quiz, questionId);
  return gradeQuestion(question, state.answers[questionId]);
}

export interface SessionScore {
  results: GradeResult[];
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
}

/** Grades every question in the quiz and aggregates the attempt score. */
export function gradeSession(state: SessionState, quiz: QuizDocument): SessionScore {
  const results = sessionQuestions(state, quiz).map((question) =>
    gradeQuestion(question, state.answers[question.id]),
  );
  const score = roundScore(results.reduce((sum, result) => sum + result.points, 0));
  const maxScore = roundScore(results.reduce((sum, result) => sum + result.maxPoints, 0));
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 10000) / 100 : 0;
  return {
    results,
    score,
    maxScore,
    percentage,
    passed: percentage >= quiz.settings.passingScore,
  };
}

export interface CompleteSessionOptions {
  /** ISO timestamp supplied by the caller to keep the engine deterministic. */
  completedAt?: string;
}

export interface CompleteOutcome {
  state: SessionState;
  summary: AttemptSummary;
}

/** Finalizes the attempt, recording `lastAttempt` and updating `bestScore`. */
export function completeSession(
  state: SessionState,
  quiz: QuizDocument,
  options: CompleteSessionOptions = {},
): CompleteOutcome {
  const score = gradeSession(state, quiz);
  const summary: AttemptSummary = {
    score: score.score,
    maxScore: score.maxScore,
    percentage: score.percentage,
    passed: score.passed,
    ...(options.completedAt === undefined ? {} : { completedAt: options.completedAt }),
  };

  const previousBest = state.bestScore;
  const isBetter =
    previousBest === undefined ||
    summary.percentage > previousBest.percentage ||
    (summary.percentage === previousBest.percentage && summary.score > previousBest.score);
  const bestScore = isBetter ? summary : previousBest;

  return {
    state: {
      ...state,
      status: "completed",
      lastAttempt: summary,
      ...(bestScore === undefined ? {} : { bestScore }),
    },
    summary,
  };
}

/** Clears the current draft for a retry while preserving the best score history. */
export function restartSession(
  state: SessionState,
  quiz: QuizDocument,
  seed: string = state.seed,
): SessionState {
  return {
    version: SESSION_VERSION,
    quizSlug: resolveQuizSlug(quiz),
    contentHash: state.contentHash,
    feedbackMode: state.feedbackMode,
    currentQuestionIndex: 0,
    status: "in-progress",
    answers: {},
    checkedQuestionIds: [],
    seed,
    selectedQuestionIds: attemptQuestionIds(quiz, seed),
    ...(state.bestScore === undefined ? {} : { bestScore: state.bestScore }),
  };
}

/** Serializes a session snapshot for localStorage. */
export function serializeSession(state: SessionState): string {
  return JSON.stringify(state);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function isSelfAssessment(value: unknown): value is LongAnswerSelfAssessment {
  if (!isRecord(value)) {
    return false;
  }
  if (value["kind"] === "rubric") {
    return isStringArray(value["checkedCriterionIds"]);
  }
  if (value["kind"] === "rating") {
    return (
      value["rating"] === "met" ||
      value["rating"] === "partially-met" ||
      value["rating"] === "not-met"
    );
  }
  return false;
}

function isAnswer(value: unknown): value is Answer {
  if (!isRecord(value)) {
    return false;
  }
  switch (value["type"]) {
    case "single-choice":
      return value["selectedOptionId"] === null || typeof value["selectedOptionId"] === "string";
    case "multi-select":
      return isStringArray(value["selectedOptionIds"]);
    case "true-false":
      return value["selectedBoolean"] === null || typeof value["selectedBoolean"] === "boolean";
    case "short-answer":
      return typeof value["text"] === "string";
    case "long-answer":
      return (
        typeof value["text"] === "string" &&
        (value["selfAssessment"] === undefined || isSelfAssessment(value["selfAssessment"]))
      );
    case "ordering":
      return isStringArray(value["order"]);
    case "matching": {
      const matches = value["matches"];
      return (
        isRecord(matches) && Object.values(matches).every((entry) => typeof entry === "string")
      );
    }
    case "terminal-output":
      return value["selectedOptionId"] === null || typeof value["selectedOptionId"] === "string";
    case "cloze": {
      const responses = value["responses"];
      return (
        isRecord(responses) && Object.values(responses).every((entry) => typeof entry === "string")
      );
    }
    default:
      return false;
  }
}

function parseAttempt(value: unknown): AttemptSummary | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const { score, maxScore, percentage, passed } = value;
  if (
    typeof score !== "number" ||
    typeof maxScore !== "number" ||
    typeof percentage !== "number" ||
    typeof passed !== "boolean"
  ) {
    return undefined;
  }
  const completedAt = typeof value["completedAt"] === "string" ? value["completedAt"] : undefined;
  return {
    score,
    maxScore,
    percentage,
    passed,
    ...(completedAt === undefined ? {} : { completedAt }),
  };
}

/**
 * Restores a persisted snapshot, validating shape, version, and quiz identity.
 * On a content-hash mismatch the draft is reset but score history is preserved.
 */
export function restoreSession(
  snapshot: unknown,
  quiz: QuizDocument,
  contentHash: string,
): SessionState | undefined {
  if (!isRecord(snapshot) || snapshot["version"] !== SESSION_VERSION) {
    return undefined;
  }
  if (snapshot["quizSlug"] !== resolveQuizSlug(quiz)) {
    return undefined;
  }

  const feedbackMode: FeedbackMode =
    snapshot["feedbackMode"] === "immediate" || snapshot["feedbackMode"] === "deferred"
      ? snapshot["feedbackMode"]
      : quiz.settings.defaultFeedbackMode;
  const lastAttempt = parseAttempt(snapshot["lastAttempt"]);
  const bestScore = parseAttempt(snapshot["bestScore"]);
  const history = {
    ...(lastAttempt === undefined ? {} : { lastAttempt }),
    ...(bestScore === undefined ? {} : { bestScore }),
  };
  const base = createSession(quiz, { contentHash, feedbackMode });

  if (snapshot["contentHash"] !== contentHash) {
    return { ...base, ...history };
  }

  const questionTypes = new Map<string, QuestionType>(
    quiz.questions.map((question) => [question.id, question.type]),
  );
  const answers: Record<string, Answer> = {};
  if (isRecord(snapshot["answers"])) {
    for (const [questionId, value] of Object.entries(snapshot["answers"])) {
      if (isAnswer(value) && questionTypes.get(questionId) === value.type) {
        answers[questionId] = value;
      }
    }
  }

  const checkedQuestionIds = isStringArray(snapshot["checkedQuestionIds"])
    ? snapshot["checkedQuestionIds"].filter((questionId) => questionTypes.has(questionId))
    : [];
  const seed = typeof snapshot["seed"] === "string" ? snapshot["seed"] : "";
  const restoredSelection = isStringArray(snapshot["selectedQuestionIds"])
    ? snapshot["selectedQuestionIds"].filter((questionId) => questionTypes.has(questionId))
    : [];
  const selectedQuestionIds =
    restoredSelection.length > 0
      ? restoredSelection
      : quiz.questions.map((question) => question.id);
  const requestedIndex =
    typeof snapshot["currentQuestionIndex"] === "number" &&
    Number.isInteger(snapshot["currentQuestionIndex"])
      ? snapshot["currentQuestionIndex"]
      : 0;
  const currentQuestionIndex = Math.min(
    Math.max(requestedIndex, 0),
    Math.max(selectedQuestionIds.length - 1, 0),
  );
  const deadlineAt =
    typeof snapshot["deadlineAt"] === "number" && Number.isFinite(snapshot["deadlineAt"])
      ? snapshot["deadlineAt"]
      : undefined;

  return {
    ...base,
    currentQuestionIndex,
    status: snapshot["status"] === "completed" ? "completed" : "in-progress",
    answers,
    checkedQuestionIds,
    seed,
    selectedQuestionIds,
    ...(deadlineAt === undefined ? {} : { deadlineAt }),
    ...history,
  };
}

/** Restores a snapshot from its serialized JSON form. */
export function restoreSessionFromJson(
  json: string,
  quiz: QuizDocument,
  contentHash: string,
): SessionState | undefined {
  try {
    return restoreSession(JSON.parse(json) as unknown, quiz, contentHash);
  } catch {
    return undefined;
  }
}
