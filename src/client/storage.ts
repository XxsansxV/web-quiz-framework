import {
  fnv1a,
  restoreSessionFromJson,
  serializeSession,
  type AttemptSummary,
  type SessionState,
} from "../engine";
import type { ColorScheme, FeedbackMode, QuizDocument } from "../schema";

const PROGRESS_PREFIX = "wqf:progress:v1:";
const COLOR_SCHEME_KEY = "wqf:color-scheme";
const FEEDBACK_MODE_KEY = "wqf:feedback-mode";

/** Minimal `localStorage` surface, injectable for tests and SSR. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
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
): SessionState | undefined {
  if (storage === undefined) {
    return undefined;
  }
  const raw = storage.getItem(progressKey(quizSlug));
  if (raw === null) {
    return undefined;
  }
  return restoreSessionFromJson(raw, quiz, contentHash);
}

/** Persists the current attempt snapshot. */
export function saveProgress(
  state: SessionState,
  storage: StorageLike | undefined = defaultStorage(),
): void {
  storage?.setItem(progressKey(state.quizSlug), serializeSession(state));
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

export function loadColorScheme(storage: StorageLike | undefined = defaultStorage()): ColorScheme {
  const value = storage?.getItem(COLOR_SCHEME_KEY);
  return value === "light" || value === "dark" || value === "auto" ? value : "auto";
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
