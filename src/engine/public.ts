/**
 * Public entry point: `web-quiz-framework/engine`.
 *
 * Sessions, grading through `gradeQuestion`, the answer-key split, and the
 * integrity log. Per-type graders, the grader and validator registries, and
 * the shuffle/PRNG helpers stay internal (see `index.ts`, the barrel the rest
 * of `src/` imports): the registries are where build-time plugins will hook
 * in, and that design is not settled.
 */
export { gradeQuestion, isAnswer } from "./grading";
export { hasResponse } from "./grading/answers";
export { needsSelfReview } from "./grading/long-answer";
export type {
  Answer,
  ClozeAnswer,
  GradeDetails,
  GradeResult,
  GradeStatus,
  LongAnswerAnswer,
  LongAnswerSelfAssessment,
  MatchingAnswer,
  MultiSelectAnswer,
  OrderingAnswer,
  ShortAnswerAnswer,
  SingleChoiceAnswer,
  TerminalOutputAnswer,
  TrueFalseAnswer,
} from "./grading";

export { joinCompiledQuiz, splitCompiledQuiz } from "./answer-key";

export {
  INTEGRITY_EVENT_LIMIT,
  parseIntegrityLog,
  recordIntegrityEvent,
  summarizeIntegrity,
} from "./integrity";
export type {
  IntegrityAction,
  IntegrityEvent,
  IntegrityEventKind,
  IntegrityLog,
  IntegrityOutcome,
} from "./integrity";

export {
  checkQuestion,
  completeSession,
  createSession,
  getQuestionResult,
  gradeSession,
  isQuestionLocked,
  recordResult,
  recordSubmission,
  remainingSeconds,
  restartSession,
  restoreSession,
  restoreSessionFromJson,
  serializeSession,
  SESSION_VERSION,
  sessionQuestions,
  sessionScore,
  setAnswer,
  setCurrentQuestionIndex,
  setDeadline,
  setFeedbackMode,
  withLocalResults,
} from "./session";
export type {
  AttemptSummary,
  CheckOutcome,
  CompleteOutcome,
  CompleteSessionOptions,
  CreateSessionOptions,
  ScoredQuiz,
  SessionScore,
  SessionState,
  SessionStatus,
} from "./session";
