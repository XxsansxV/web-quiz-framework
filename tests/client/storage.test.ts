import { describe, expect, it } from "vitest";
import {
  clearProgress,
  computeContentHash,
  loadColorScheme,
  loadFeedbackMode,
  loadProgress,
  loadProgressSummary,
  progressKey,
  saveColorScheme,
  saveFeedbackMode,
  saveProgress,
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
    expect(loadColorScheme(storage)).toBe("auto");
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
    expect(loadColorScheme(undefined)).toBe("auto");
  });
});
