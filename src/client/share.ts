import type { GradeStatus } from "../engine";

export interface SharedQuestionResult {
  id: string;
  status: GradeStatus;
  points: number;
  max: number;
}

/** Compact attempt summary encoded into a result URL fragment. */
export interface SharedResult {
  v: 1;
  quiz: string;
  title: string;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  completedAt?: string;
  results: SharedQuestionResult[];
}

const HASH_KEY = "wqf-result";

function toBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): string {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

const GRADE_STATUSES: ReadonlySet<string> = new Set<GradeStatus>([
  "correct",
  "partial",
  "incorrect",
  "unanswered",
  "needs-self-review",
]);

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isSharedQuestionResult(value: unknown): value is SharedQuestionResult {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record["id"] === "string" &&
    typeof record["status"] === "string" &&
    GRADE_STATUSES.has(record["status"]) &&
    isFiniteNumber(record["points"]) &&
    isFiniteNumber(record["max"])
  );
}

/**
 * Validates a decoded payload. Links are built client-side, so a valid shape
 * says nothing about authenticity; the UI labels shared results as unverified.
 */
function isSharedResult(value: unknown): value is SharedResult {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record["v"] === 1 &&
    typeof record["quiz"] === "string" &&
    typeof record["title"] === "string" &&
    isFiniteNumber(record["score"]) &&
    isFiniteNumber(record["maxScore"]) &&
    isFiniteNumber(record["percentage"]) &&
    typeof record["passed"] === "boolean" &&
    Array.isArray(record["results"]) &&
    record["results"].every(isSharedQuestionResult) &&
    (record["completedAt"] === undefined || typeof record["completedAt"] === "string")
  );
}

export function encodeSharedResult(result: SharedResult): string {
  return toBase64Url(JSON.stringify(result));
}

export function decodeSharedResult(value: string): SharedResult | undefined {
  try {
    const parsed: unknown = JSON.parse(fromBase64Url(value));
    return isSharedResult(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** Reads a shared result from a URL hash (`#wqf-result=<payload>`). */
export function sharedResultFromHash(hash: string): SharedResult | undefined {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const value = params.get(HASH_KEY);
  return value === null ? undefined : decodeSharedResult(value);
}

/** Builds a shareable URL for the given page and result. */
export function sharedResultUrl(pageUrl: string, result: SharedResult): string {
  return `${pageUrl}#${HASH_KEY}=${encodeSharedResult(result)}`;
}
