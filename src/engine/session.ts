import { resolveQuizSlug } from "../schema/constants";
import type { FeedbackMode, QuizDocument, QuestionType } from "../schema";
import { gradeQuestion, roundScore, type Answer, type GradeResult } from "./grading";
import { isAnswer } from "./grading/answers";
import { parseIntegrityLog, type IntegrityLog } from "./integrity";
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
  /**
   * Grades received so far, by question id: checked questions while
   * answering, every presented question once submitted. Stored rather than
   * recomputed so a remote grader's answers survive a reload.
   */
  results?: Record<string, GradeResult>;
  /** Integrity-mode record of this attempt (`settings.integrity`). */
  integrity?: IntegrityLog;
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

/**
 * Stores a grade for one question and locks it. The grade may come from this
 * engine or from a remote grader; an already locked question keeps its grade.
 */
export function recordResult(state: SessionState, result: GradeResult): SessionState {
  const questionId = result.questionId;
  if (isQuestionLocked(state, questionId) && state.results?.[questionId] !== undefined) {
    return state;
  }
  return {
    ...state,
    checkedQuestionIds: isQuestionLocked(state, questionId)
      ? state.checkedQuestionIds
      : [...state.checkedQuestionIds, questionId],
    results: { ...state.results, [questionId]: result },
  };
}

/** Grades one question immediately and locks it (immediate feedback mode). */
export function checkQuestion(
  state: SessionState,
  quiz: QuizDocument,
  questionId: string,
): CheckOutcome {
  const stored = state.results?.[questionId];
  if (isQuestionLocked(state, questionId) && stored !== undefined) {
    return { state, result: stored };
  }
  const question = findQuestion(quiz, questionId);
  const result = gradeQuestion(question, state.answers[questionId]);
  return { state: recordResult(state, result), result };
}

/** Stored grade for a checked (or submitted) question, else `undefined`. */
export function getQuestionResult(
  state: SessionState,
  questionId: string,
): GradeResult | undefined {
  if (!isQuestionLocked(state, questionId) && state.status !== "completed") {
    return undefined;
  }
  return state.results?.[questionId];
}

/**
 * Fills in grades this engine can compute but the session doesn't hold yet:
 * checked questions, and every presented question of a completed attempt.
 * Used for snapshots saved before grades were stored.
 */
export function withLocalResults(state: SessionState, quiz: QuizDocument): SessionState {
  const needed =
    state.status === "completed"
      ? sessionQuestions(state, quiz).map((question) => question.id)
      : state.checkedQuestionIds;
  const missing = needed.filter((questionId) => state.results?.[questionId] === undefined);
  if (missing.length === 0) {
    return state;
  }
  const results = { ...state.results };
  for (const questionId of missing) {
    const question = quiz.questions.find((candidate) => candidate.id === questionId);
    if (question !== undefined) {
      results[questionId] = gradeQuestion(question, state.answers[questionId]);
    }
  }
  return { ...state, results };
}

export interface SessionScore {
  results: GradeResult[];
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
}

/** Adds up per-question grades into an attempt score. */
function aggregate(results: GradeResult[], passingScore: number): SessionScore {
  const score = roundScore(results.reduce((sum, result) => sum + result.points, 0));
  const maxScore = roundScore(results.reduce((sum, result) => sum + result.maxPoints, 0));
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 10000) / 100 : 0;
  return { results, score, maxScore, percentage, passed: percentage >= passingScore };
}

/** Grades every presented question with this engine and aggregates the attempt score. */
export function gradeSession(state: SessionState, quiz: QuizDocument): SessionScore {
  const results = sessionQuestions(state, quiz).map((question) =>
    gradeQuestion(question, state.answers[question.id]),
  );
  return aggregate(results, quiz.settings.passingScore);
}

/** The subset of a quiz needed to score stored grades (public data is enough). */
export interface ScoredQuiz {
  questions: readonly { id: string; type: QuestionType; points: number }[];
  settings: { passingScore: number };
}

/**
 * The attempt score from stored grades only, without the answer key: a
 * presented question with no stored grade counts as unanswered.
 */
export function sessionScore(state: SessionState, quiz: ScoredQuiz): SessionScore {
  const results = sessionQuestions(state, quiz).map(
    (question) =>
      state.results?.[question.id] ?? {
        questionId: question.id,
        type: question.type,
        status: "unanswered" as const,
        points: 0,
        maxPoints: question.points,
      },
  );
  return aggregate(results, quiz.settings.passingScore);
}

export interface CompleteSessionOptions {
  /** ISO timestamp supplied by the caller to keep the engine deterministic. */
  completedAt?: string;
}

export interface CompleteOutcome {
  state: SessionState;
  summary: AttemptSummary;
}

/** Finalizes the attempt with this engine's grades (see `recordSubmission`). */
export function completeSession(
  state: SessionState,
  quiz: QuizDocument,
  options: CompleteSessionOptions = {},
): CompleteOutcome {
  return recordSubmission(state, gradeSession(state, quiz), options);
}

/**
 * Finalizes the attempt with a submitted score, from this engine or a remote
 * grader: stores every grade, records `lastAttempt`, and updates `bestScore`.
 */
export function recordSubmission(
  state: SessionState,
  score: SessionScore,
  options: CompleteSessionOptions = {},
): CompleteOutcome {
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
      results: Object.fromEntries(score.results.map((result) => [result.questionId, result])),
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

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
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

const GRADE_STATUSES = new Set([
  "correct",
  "partial",
  "incorrect",
  "unanswered",
  "needs-self-review",
]);

/** Stored grades from a snapshot, kept only for known questions of the same type. */
function parseResults(
  value: unknown,
  questionTypes: ReadonlyMap<string, QuestionType>,
): Record<string, GradeResult> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const results: Record<string, GradeResult> = {};
  for (const [questionId, entry] of Object.entries(value)) {
    if (
      isRecord(entry) &&
      entry["questionId"] === questionId &&
      questionTypes.get(questionId) === entry["type"] &&
      typeof entry["status"] === "string" &&
      GRADE_STATUSES.has(entry["status"]) &&
      typeof entry["points"] === "number" &&
      typeof entry["maxPoints"] === "number" &&
      (entry["details"] === undefined || isRecord(entry["details"]))
    ) {
      results[questionId] = entry as unknown as GradeResult;
    }
  }
  return Object.keys(results).length > 0 ? results : undefined;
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
  // The selection is a pure function of the seed (pool draw and shuffle), so a
  // snapshot is trusted only when it matches that exactly. A partial, reordered,
  // duplicated, or foreign list is replaced instead of patched.
  const expectedSelection = attemptQuestionIds(quiz, seed);
  const selectedQuestionIds =
    isStringArray(snapshot["selectedQuestionIds"]) &&
    sameIds(snapshot["selectedQuestionIds"], expectedSelection)
      ? snapshot["selectedQuestionIds"]
      : expectedSelection;
  const results = parseResults(snapshot["results"], questionTypes);
  const integrity = parseIntegrityLog(snapshot["integrity"]);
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
    ...(results === undefined ? {} : { results }),
    ...(integrity === undefined ? {} : { integrity }),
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
