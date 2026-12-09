import {
  fnv1a,
  restoreSessionFromJson,
  serializeSession,
  type AttemptSummary,
  type GradeStatus,
  type SessionState,
} from "../engine";
import type { ColorScheme, FeedbackMode, QuizDocument } from "../schema";
import { scheduleCard, type SrsCardState, type SrsRating } from "./srs";

const PROGRESS_PREFIX = "wqf:progress:v1:";
const COLOR_SCHEME_KEY = "wqf:color-scheme";
const FEEDBACK_MODE_KEY = "wqf:feedback-mode";

/** Minimal `localStorage` surface, injectable for tests and SSR. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  /** Optional enumeration; enables `clearAllData`. */
  key?(index: number): string | null;
  readonly length?: number;
}

function defaultStorage(): StorageLike | undefined {
  if (typeof document === "undefined") {
    // No DOM (SSR, tests, build-time rendering): never touch Node's experimental
    // localStorage global.
    return undefined;
  }
  try {
    return globalThis.localStorage;
  } catch {
    // Access can throw in privacy-restricted contexts.
    return undefined;
  }
}

/** localStorage key for a quiz's progress snapshot. */
export function progressKey(quizSlug: string): string {
  return `${PROGRESS_PREFIX}${quizSlug}`;
}

/** Stable short hash used to detect incompatible quiz changes. */
export function computeContentHash(value: unknown): string {
  return fnv1a(JSON.stringify(value)).toString(16).padStart(8, "0");
}

/** Loads and restores a persisted attempt, resetting stale drafts via contentHash. */
export function loadProgress(
  quizSlug: string,
  quiz: QuizDocument,
  contentHash: string,
  storage: StorageLike | undefined = defaultStorage(),
  key: string = progressKey(quizSlug),
): SessionState | undefined {
  if (storage === undefined) {
    return undefined;
  }
  const raw = storage.getItem(key);
  if (raw === null) {
    return undefined;
  }
  return restoreSessionFromJson(raw, quiz, contentHash);
}

/** Persists the current attempt snapshot. */
export function saveProgress(
  state: SessionState,
  storage: StorageLike | undefined = defaultStorage(),
  key: string = progressKey(state.quizSlug),
): void {
  storage?.setItem(key, serializeSession(state));
}

export function clearProgress(
  quizSlug: string,
  storage: StorageLike | undefined = defaultStorage(),
): void {
  storage?.removeItem(progressKey(quizSlug));
}

/** Lightweight progress info for catalog cards (no quiz document needed). */
export interface ProgressSummary {
  quizSlug: string;
  status: "in-progress" | "completed";
  answered: number;
  checked: number;
  bestScore?: AttemptSummary;
  lastAttempt?: AttemptSummary;
}

function parseAttempt(value: unknown): AttemptSummary | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const { score, maxScore, percentage, passed } = record;
  if (
    typeof score !== "number" ||
    typeof maxScore !== "number" ||
    typeof percentage !== "number" ||
    typeof passed !== "boolean"
  ) {
    return undefined;
  }
  const completedAt = typeof record["completedAt"] === "string" ? record["completedAt"] : undefined;
  return {
    score,
    maxScore,
    percentage,
    passed,
    ...(completedAt === undefined ? {} : { completedAt }),
  };
}

/** Reads catalog-card status without re-validating the whole quiz. */
export function loadProgressSummary(
  quizSlug: string,
  storage: StorageLike | undefined = defaultStorage(),
): ProgressSummary | undefined {
  if (storage === undefined) {
    return undefined;
  }
  const raw = storage.getItem(progressKey(quizSlug));
  if (raw === null) {
    return undefined;
  }
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (data["version"] !== 1 || data["quizSlug"] !== quizSlug) {
      return undefined;
    }
    const answers = data["answers"];
    const checked = data["checkedQuestionIds"];
    return {
      quizSlug,
      status: data["status"] === "completed" ? "completed" : "in-progress",
      answered:
        typeof answers === "object" && answers !== null && !Array.isArray(answers)
          ? Object.keys(answers).length
          : 0,
      checked: Array.isArray(checked) ? checked.length : 0,
      bestScore: parseAttempt(data["bestScore"]),
      lastAttempt: parseAttempt(data["lastAttempt"]),
    };
  } catch {
    return undefined;
  }
}

export function loadColorScheme(
  storage: StorageLike | undefined = defaultStorage(),
): ColorScheme | undefined {
  const value = storage?.getItem(COLOR_SCHEME_KEY);
  return value === "light" || value === "dark" || value === "auto" ? value : undefined;
}

export function saveColorScheme(
  scheme: ColorScheme,
  storage: StorageLike | undefined = defaultStorage(),
): void {
  storage?.setItem(COLOR_SCHEME_KEY, scheme);
}

/** Global feedback-mode preference applied to newly started quizzes. */
export function loadFeedbackMode(
  storage: StorageLike | undefined = defaultStorage(),
): FeedbackMode | undefined {
  const value = storage?.getItem(FEEDBACK_MODE_KEY);
  return value === "immediate" || value === "deferred" ? value : undefined;
}

export function saveFeedbackMode(
  mode: FeedbackMode,
  storage: StorageLike | undefined = defaultStorage(),
): void {
  storage?.setItem(FEEDBACK_MODE_KEY, mode);
}

const MISSED_PREFIX = "wqf:missed:v1:";
const HISTORY_PREFIX = "wqf:history:v1:";
const HISTORY_LIMIT = 20;

/** localStorage key for a quiz's missed-question queue. */
export function missedKey(quizSlug: string): string {
  return `${MISSED_PREFIX}${quizSlug}`;
}

export function loadMissedQuestions(
  quizSlug: string,
  storage: StorageLike | undefined = defaultStorage(),
): string[] {
  const raw = storage?.getItem(missedKey(quizSlug));
  if (raw === null || raw === undefined) {
    return [];
  }
  try {
    const data = JSON.parse(raw) as unknown;
    return Array.isArray(data)
      ? data.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    return [];
  }
}

export function saveMissedQuestions(
  quizSlug: string,
  questionIds: readonly string[],
  storage: StorageLike | undefined = defaultStorage(),
): void {
  storage?.setItem(missedKey(quizSlug), JSON.stringify([...new Set(questionIds)]));
}

/** Adds non-correct questions to the queue and removes mastered ones. */
export function updateMissedQuestions(
  quizSlug: string,
  results: readonly { questionId: string; status: GradeStatus }[],
  storage: StorageLike | undefined = defaultStorage(),
): string[] {
  const queue = new Set(loadMissedQuestions(quizSlug, storage));
  for (const result of results) {
    if (result.status === "correct") {
      queue.delete(result.questionId);
    } else {
      queue.add(result.questionId);
    }
  }
  const updated = [...queue];
  saveMissedQuestions(quizSlug, updated, storage);
  return updated;
}

/** localStorage key for a quiz's attempt history. */
export function historyKey(quizSlug: string): string {
  return `${HISTORY_PREFIX}${quizSlug}`;
}

export function loadAttemptHistory(
  quizSlug: string,
  storage: StorageLike | undefined = defaultStorage(),
): AttemptSummary[] {
  const raw = storage?.getItem(historyKey(quizSlug));
  if (raw === null || raw === undefined) {
    return [];
  }
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) {
      return [];
    }
    return data
      .map((entry) => parseAttempt(entry))
      .filter((entry): entry is AttemptSummary => entry !== undefined);
  } catch {
    return [];
  }
}

/** Appends an attempt to the capped history and returns the updated list. */
export function recordAttempt(
  quizSlug: string,
  attempt: AttemptSummary,
  storage: StorageLike | undefined = defaultStorage(),
): AttemptSummary[] {
  const history = loadAttemptHistory(quizSlug, storage);
  // Re-rendering or refreshing a completed results page must not count again.
  const duplicate =
    attempt.completedAt !== undefined &&
    history.some(
      (entry) =>
        entry.completedAt === attempt.completedAt &&
        entry.score === attempt.score &&
        entry.maxScore === attempt.maxScore,
    );
  if (duplicate) {
    return history;
  }
  const updated = [...history, attempt].slice(-HISTORY_LIMIT);
  storage?.setItem(historyKey(quizSlug), JSON.stringify(updated));
  return updated;
}

export function attemptHistoryToJson(attempts: readonly AttemptSummary[]): string {
  return `${JSON.stringify(attempts, null, 2)}\n`;
}

function csvField(value: string | number | boolean | undefined): string {
  if (value === undefined) {
    return "";
  }
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function attemptHistoryToCsv(attempts: readonly AttemptSummary[]): string {
  const rows = attempts.map((attempt) =>
    [attempt.completedAt, attempt.score, attempt.maxScore, attempt.percentage, attempt.passed]
      .map(csvField)
      .join(","),
  );
  return ["completedAt,score,maxScore,percentage,passed", ...rows].join("\n") + "\n";
}

const SRS_PREFIX = "wqf:srs:v1:";

/** localStorage key for a quiz's spaced-repetition state. */
export function srsKey(quizSlug: string): string {
  return `${SRS_PREFIX}${quizSlug}`;
}

function parseCardState(value: unknown): SrsCardState | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const { ease, intervalDays, dueAt, reviews, lastRating } = record;
  if (
    typeof ease !== "number" ||
    typeof intervalDays !== "number" ||
    typeof dueAt !== "number" ||
    typeof reviews !== "number" ||
    (lastRating !== "again" &&
      lastRating !== "hard" &&
      lastRating !== "good" &&
      lastRating !== "easy")
  ) {
    return undefined;
  }
  return { ease, intervalDays, dueAt, reviews, lastRating };
}

export function loadSrsCards(
  quizSlug: string,
  storage: StorageLike | undefined = defaultStorage(),
): Record<string, SrsCardState> {
  const raw = storage?.getItem(srsKey(quizSlug));
  if (raw === null || raw === undefined) {
    return {};
  }
  try {
    const data = JSON.parse(raw) as unknown;
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      return {};
    }
    const cards: Record<string, SrsCardState> = {};
    for (const [questionId, value] of Object.entries(data)) {
      const card = parseCardState(value);
      if (card !== undefined) {
        cards[questionId] = card;
      }
    }
    return cards;
  } catch {
    return {};
  }
}

export function saveSrsCards(
  quizSlug: string,
  cards: Readonly<Record<string, SrsCardState>>,
  storage: StorageLike | undefined = defaultStorage(),
): void {
  storage?.setItem(srsKey(quizSlug), JSON.stringify(cards));
}

/** Schedules one flashcard review and persists the updated state. */
export function recordSrsReview(
  quizSlug: string,
  questionId: string,
  rating: SrsRating,
  now: number,
  storage: StorageLike | undefined = defaultStorage(),
): Record<string, SrsCardState> {
  const cards = loadSrsCards(quizSlug, storage);
  cards[questionId] = scheduleCard(cards[questionId], rating, now);
  saveSrsCards(quizSlug, cards, storage);
  return cards;
}

/** Removes every locally saved artifact for one quiz. */
export function clearQuizData(
  quizSlug: string,
  storage: StorageLike | undefined = defaultStorage(),
): void {
  storage?.removeItem(progressKey(quizSlug));
  storage?.removeItem(missedKey(quizSlug));
  storage?.removeItem(historyKey(quizSlug));
  storage?.removeItem(srsKey(quizSlug));
}

/** Removes all framework keys (falls back to preferences for minimal adapters). */
export function clearAllData(storage: StorageLike | undefined = defaultStorage()): void {
  if (storage === undefined) {
    return;
  }
  if (storage.key !== undefined && storage.length !== undefined) {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key !== null && key.startsWith("wqf:")) {
        keys.push(key);
      }
    }
    for (const key of keys) {
      storage.removeItem(key);
    }
    return;
  }
  storage.removeItem(COLOR_SCHEME_KEY);
  storage.removeItem(FEEDBACK_MODE_KEY);
}
