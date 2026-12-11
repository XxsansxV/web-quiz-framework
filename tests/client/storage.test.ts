import { afterEach, describe, expect, it } from "vitest";
import {
  attemptHistoryToCsv,
  attemptHistoryToJson,
  clearAllData,
  clearProgress,
  clearQuizData,
  computeContentHash,
  loadAttemptHistory,
  loadColorScheme,
  loadFeedbackMode,
  loadMissedQuestions,
  loadProgress,
  loadProgressSummary,
  progressKey,
  recordAttempt,
  saveColorScheme,
  saveFeedbackMode,
  saveProgress,
  updateMissedQuestions,
  setStorageNamespace,
  type StorageLike,
} from "../../src/client/storage";
import { completeSession, createSession, setAnswer } from "../../src/engine";
import { QuizDocumentSchema } from "../../src/schema";

class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }

  get length(): number {
    return this.data.size;
  }
}

const quiz = QuizDocumentSchema.parse({
  schemaVersion: "1.0",
  id: "storage-quiz",
  title: "Storage Quiz",
  questions: [
    {
      id: "q1",
      type: "single-choice",
      prompt: "Pick one",
      options: [
        { id: "a", text: "A" },
        { id: "b", text: "B" },
      ],
      correctOptionId: "a",
    },
  ],
});

describe("client storage", () => {
  it("uses the documented progress key", () => {
    expect(progressKey("intro-to-ts")).toBe("wqf:progress:v1:intro-to-ts");
  });

  it("computes a stable content hash", () => {
    expect(computeContentHash({ a: 1 })).toBe(computeContentHash({ a: 1 }));
    expect(computeContentHash({ a: 1 })).not.toBe(computeContentHash({ a: 2 }));
    expect(computeContentHash({ a: 1 })).toMatch(/^[0-9a-f]{8}$/);
  });

  it("round-trips a session snapshot", () => {
    const storage = new MemoryStorage();
    let state = createSession(quiz, { contentHash: "hash-1" });
    state = setAnswer(state, "q1", { type: "single-choice", selectedOptionId: "a" });
    saveProgress(state, storage);
    expect(loadProgress("storage-quiz", quiz, "hash-1", storage)).toEqual(state);
  });

  it("supports per-instance storage keys", () => {
    const storage = new MemoryStorage();
    const state = createSession(quiz, { contentHash: "hash-1" });
    saveProgress(state, storage, "custom-key");
    expect(storage.getItem("custom-key")).not.toBeNull();
    expect(loadProgress("storage-quiz", quiz, "hash-1", storage, "custom-key")).toEqual(state);
    expect(loadProgress("storage-quiz", quiz, "hash-1", storage)).toBeUndefined();
  });

  it("resets a stale draft but keeps score history on hash mismatch", () => {
    const storage = new MemoryStorage();
    let state = createSession(quiz, { contentHash: "old-hash" });
    state = setAnswer(state, "q1", { type: "single-choice", selectedOptionId: "a" });
    const completed = completeSession(state, quiz).state;
    saveProgress(completed, storage);

    const restored = loadProgress("storage-quiz", quiz, "new-hash", storage);
    expect(restored?.contentHash).toBe("new-hash");
    expect(restored?.answers).toEqual({});
    expect(restored?.bestScore).toEqual(completed.bestScore);
  });

  it("summarizes progress for catalog cards", () => {
    const storage = new MemoryStorage();
    let state = createSession(quiz, { contentHash: "hash-1" });
    state = setAnswer(state, "q1", { type: "single-choice", selectedOptionId: "a" });
    saveProgress(state, storage);

    expect(loadProgressSummary("storage-quiz", storage)).toMatchObject({
      quizSlug: "storage-quiz",
      status: "in-progress",
      answered: 1,
    });
  });

  it("ignores corrupt snapshots", () => {
    const storage = new MemoryStorage();
    storage.setItem(progressKey("storage-quiz"), "not json");
    expect(loadProgress("storage-quiz", quiz, "hash-1", storage)).toBeUndefined();
    expect(loadProgressSummary("storage-quiz", storage)).toBeUndefined();
  });

  it("clears progress", () => {
    const storage = new MemoryStorage();
    saveProgress(createSession(quiz, { contentHash: "hash-1" }), storage);
    clearProgress("storage-quiz", storage);
    expect(loadProgressSummary("storage-quiz", storage)).toBeUndefined();
  });

  it("persists the color scheme", () => {
    const storage = new MemoryStorage();
    expect(loadColorScheme(storage)).toBeUndefined();
    saveColorScheme("dark", storage);
    expect(loadColorScheme(storage)).toBe("dark");
  });

  it("persists the global feedback preference", () => {
    const storage = new MemoryStorage();
    expect(loadFeedbackMode(storage)).toBeUndefined();
    saveFeedbackMode("deferred", storage);
    expect(loadFeedbackMode(storage)).toBe("deferred");
  });

  it("degrades gracefully without localStorage", () => {
    expect(loadProgress("storage-quiz", quiz, "hash-1", undefined)).toBeUndefined();
    expect(loadProgressSummary("storage-quiz", undefined)).toBeUndefined();
    expect(loadColorScheme(undefined)).toBeUndefined();
  });

  it("tracks missed questions across attempts", () => {
    const storage = new MemoryStorage();
    expect(
      updateMissedQuestions(
        "storage-quiz",
        [
          { questionId: "q1", status: "incorrect" },
          { questionId: "q2", status: "correct" },
        ],
        storage,
      ),
    ).toEqual(["q1"]);
    expect(loadMissedQuestions("storage-quiz", storage)).toEqual(["q1"]);

    expect(
      updateMissedQuestions(
        "storage-quiz",
        [
          { questionId: "q1", status: "correct" },
          { questionId: "q2", status: "partial" },
        ],
        storage,
      ),
    ).toEqual(["q2"]);
  });

  it("records attempt history and exports JSON/CSV", () => {
    const storage = new MemoryStorage();
    const attempt = {
      score: 3,
      maxScore: 4,
      percentage: 75,
      passed: true,
      completedAt: "2026-12-07T12:00:00.000Z",
    };
    recordAttempt("storage-quiz", attempt, storage);
    recordAttempt("storage-quiz", { ...attempt, score: 4, percentage: 100 }, storage);

    const history = loadAttemptHistory("storage-quiz", storage);
    expect(history).toHaveLength(2);
    expect(JSON.parse(attemptHistoryToJson(history))).toEqual(history);
    const csv = attemptHistoryToCsv(history);
    expect(csv.split("\n")[0]).toBe("completedAt,score,maxScore,percentage,passed");
    expect(csv).toContain("2026-12-07T12:00:00.000Z,3,4,75,true");
  });

  it("does not record the same attempt twice", () => {
    const storage = new MemoryStorage();
    const attempt = {
      score: 3,
      maxScore: 4,
      percentage: 75,
      passed: true,
      completedAt: "2026-12-07T12:00:00.000Z",
    };
    recordAttempt("storage-quiz", attempt, storage);
    recordAttempt("storage-quiz", attempt, storage);
    expect(loadAttemptHistory("storage-quiz", storage)).toHaveLength(1);
  });

  it("caps attempt history at 20 entries", () => {
    const storage = new MemoryStorage();
    for (let index = 0; index < 25; index += 1) {
      recordAttempt(
        "storage-quiz",
        { score: index, maxScore: 25, percentage: index, passed: false },
        storage,
      );
    }
    expect(loadAttemptHistory("storage-quiz", storage)).toHaveLength(20);
  });

  it("clears per-quiz and all local data", () => {
    const storage = new MemoryStorage();
    storage.setItem("wqf:progress:v1:a", "{}");
    storage.setItem("wqf:missed:v1:a", "[]");
    storage.setItem("wqf:history:v1:a", "[]");
    storage.setItem("wqf:srs:v1:a", "{}");
    storage.setItem("other", "keep");

    clearQuizData("a", storage);
    expect(storage.getItem("wqf:progress:v1:a")).toBeNull();
    expect(storage.getItem("wqf:srs:v1:a")).toBeNull();
    expect(storage.getItem("other")).toBe("keep");

    storage.setItem("wqf:color-scheme", "dark");
    clearAllData(storage);
    expect(storage.getItem("wqf:color-scheme")).toBeNull();
    expect(storage.getItem("other")).toBe("keep");
  });
});

describe("per-site storage namespaces", () => {
  afterEach(() => {
    setStorageNamespace("/");
  });

  it("keeps root sites on the original keys", () => {
    setStorageNamespace("/");
    expect(progressKey("a")).toBe("wqf:progress:v1:a");
  });

  it("keeps sub-path sites apart and only clears their own keys", () => {
    const storage = new MemoryStorage();
    setStorageNamespace("/site-a/", storage);
    expect(progressKey("a")).toBe("wqf@/site-a/:progress:v1:a");
    saveColorScheme("dark", storage);

    setStorageNamespace("/site-b/", storage);
    expect(loadColorScheme(storage)).toBeUndefined();
    saveColorScheme("light", storage);
    clearAllData(storage);
    expect(storage.getItem("wqf@/site-b/:color-scheme")).toBeNull();
    expect(storage.getItem("wqf@/site-a/:color-scheme")).toBe("dark");
  });

  it("copies old unscoped data once, and never back after clearing", () => {
    const storage = new MemoryStorage();
    storage.setItem("wqf:progress:v1:a", "saved");
    setStorageNamespace("/repo/", storage);
    expect(storage.getItem("wqf@/repo/:progress:v1:a")).toBe("saved");
    expect(storage.getItem("wqf:progress:v1:a")).toBe("saved");

    clearAllData(storage);
    setStorageNamespace("/repo/", storage);
    expect(storage.getItem("wqf@/repo/:progress:v1:a")).toBeNull();
  });
});
