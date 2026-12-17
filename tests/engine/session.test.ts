import { describe, expect, it } from "vitest";
import {
  checkQuestion,
  completeSession,
  createSession,
  getQuestionResult,
  gradeSession,
  isQuestionLocked,
  remainingSeconds,
  restartSession,
  restoreSession,
  restoreSessionFromJson,
  serializeSession,
  sessionQuestions,
  setAnswer,
  setCurrentQuestionIndex,
  setDeadline,
  setFeedbackMode,
} from "../../src/engine/session";
import type { Answer, SessionState } from "../../src/engine";
import { QuizDocumentSchema, type QuizDocument } from "../../src/schema";

function makeQuiz(): QuizDocument {
  return QuizDocumentSchema.parse({
    schemaVersion: "1.0",
    id: "session-quiz",
    title: "Session Quiz",
    settings: { defaultFeedbackMode: "deferred", passingScore: 60 },
    questions: [
      {
        id: "q1",
        type: "single-choice",
        prompt: "Pick one",
        points: 2,
        options: [
          { id: "a", text: "A" },
          { id: "b", text: "B" },
        ],
        correctOptionId: "a",
      },
      { id: "q2", type: "true-false", prompt: "True?", points: 2, correctAnswer: true },
    ],
  });
}

const q1Correct: Answer = { type: "single-choice", selectedOptionId: "a" };
const q1Wrong: Answer = { type: "single-choice", selectedOptionId: "b" };
const q2Correct: Answer = { type: "true-false", selectedBoolean: true };

function answeredSession(
  quiz: QuizDocument,
  answers: Record<string, Answer> = { q1: q1Correct, q2: q2Correct },
): SessionState {
  let state = createSession(quiz, { contentHash: "hash-1" });
  for (const [questionId, answer] of Object.entries(answers)) {
    state = setAnswer(state, questionId, answer);
  }
  return state;
}

describe("createSession", () => {
  it("starts from the quiz defaults", () => {
    const state = createSession(makeQuiz(), { contentHash: "hash-1" });
    expect(state).toMatchObject({
      version: 1,
      quizSlug: "session-quiz",
      contentHash: "hash-1",
      feedbackMode: "deferred",
      currentQuestionIndex: 0,
      status: "in-progress",
      answers: {},
      checkedQuestionIds: [],
    });
  });

  it("accepts a feedback mode override", () => {
    expect(
      createSession(makeQuiz(), { contentHash: "hash-1", feedbackMode: "immediate" }).feedbackMode,
    ).toBe("immediate");
  });
});

describe("feedback mode toggling", () => {
  it("preserves draft answers and checked results in both directions", () => {
    const quiz = makeQuiz();
    let state = answeredSession(quiz);
    state = checkQuestion(state, quiz, "q1").state;

    const immediate = setFeedbackMode(state, "immediate");
    expect(immediate.feedbackMode).toBe("immediate");
    expect(immediate.answers).toEqual(state.answers);
    expect(immediate.checkedQuestionIds).toEqual(["q1"]);

    const deferred = setFeedbackMode(immediate, "deferred");
    expect(deferred.answers).toEqual(state.answers);
    expect(deferred.checkedQuestionIds).toEqual(["q1"]);
  });
});

describe("answers and checks", () => {
  it("records draft answers", () => {
    const quiz = makeQuiz();
    const state = setAnswer(createSession(quiz, { contentHash: "hash-1" }), "q1", q1Correct);
    expect(state.answers["q1"]).toEqual(q1Correct);
  });

  it("locks a question after checking and ignores later edits", () => {
    const quiz = makeQuiz();
    let state = setAnswer(createSession(quiz, { contentHash: "hash-1" }), "q1", q1Correct);
    state = checkQuestion(state, quiz, "q1").state;
    expect(isQuestionLocked(state, "q1")).toBe(true);
    expect(setAnswer(state, "q1", q1Wrong).answers["q1"]).toEqual(q1Correct);
  });

  it("grades immediately and is idempotent", () => {
    const quiz = makeQuiz();
    const outcome = checkQuestion(answeredSession(quiz), quiz, "q1");
    expect(outcome.result).toMatchObject({ status: "correct", points: 2, maxPoints: 2 });
    expect(outcome.state.checkedQuestionIds).toEqual(["q1"]);

    const again = checkQuestion(outcome.state, quiz, "q1");
    expect(again.state).toEqual(outcome.state);
    expect(again.result).toEqual(outcome.result);
  });

  it("exposes a result only for checked questions", () => {
    const quiz = makeQuiz();
    const state = answeredSession(quiz);
    expect(getQuestionResult(state, "q1")).toBeUndefined();
    const checked = checkQuestion(state, quiz, "q1").state;
    expect(getQuestionResult(checked, "q1")?.status).toBe("correct");
  });

  it("throws for an unknown question id", () => {
    const quiz = makeQuiz();
    expect(() => checkQuestion(answeredSession(quiz), quiz, "missing")).toThrow(
      "Unknown question id: missing",
    );
  });

  it("clamps the paginated cursor", () => {
    const quiz = makeQuiz();
    const state = createSession(quiz, { contentHash: "hash-1" });
    expect(setCurrentQuestionIndex(state, -5, quiz).currentQuestionIndex).toBe(0);
    expect(setCurrentQuestionIndex(state, 99, quiz).currentQuestionIndex).toBe(1);
    expect(setCurrentQuestionIndex(state, 1, quiz).currentQuestionIndex).toBe(1);
  });
});

describe("gradeSession", () => {
  it("aggregates a perfect attempt", () => {
    const quiz = makeQuiz();
    expect(gradeSession(answeredSession(quiz), quiz)).toMatchObject({
      score: 4,
      maxScore: 4,
      percentage: 100,
      passed: true,
    });
  });

  it("handles partial attempts and the passing threshold", () => {
    const quiz = makeQuiz();
    const score = gradeSession(answeredSession(quiz, { q1: q1Correct }), quiz);
    expect(score).toMatchObject({ score: 2, maxScore: 4, percentage: 50, passed: false });
    expect(score.results.map((result) => result.status)).toEqual(["correct", "unanswered"]);
  });
});

describe("completeSession", () => {
  it("records the attempt and updates the best score", () => {
    const quiz = makeQuiz();
    const outcome = completeSession(answeredSession(quiz), quiz, {
      completedAt: "2026-12-07T12:00:00.000Z",
    });
    expect(outcome.summary).toEqual({
      score: 4,
      maxScore: 4,
      percentage: 100,
      passed: true,
      completedAt: "2026-12-07T12:00:00.000Z",
    });
    expect(outcome.state.status).toBe("completed");
    expect(outcome.state.lastAttempt).toEqual(outcome.summary);
    expect(outcome.state.bestScore).toEqual(outcome.summary);
  });

  it("keeps the best score when a retry is worse, and replaces it when better", () => {
    const quiz = makeQuiz();
    const first = completeSession(answeredSession(quiz, { q1: q1Correct }), quiz);
    expect(first.summary.percentage).toBe(50);

    const retry = restartSession(first.state, quiz);
    const second = completeSession(retry, quiz);
    expect(second.summary.percentage).toBe(0);
    expect(second.state.lastAttempt?.percentage).toBe(0);
    expect(second.state.bestScore?.percentage).toBe(50);

    let thirdDraft = restartSession(second.state, quiz);
    thirdDraft = setAnswer(thirdDraft, "q1", q1Correct);
    thirdDraft = setAnswer(thirdDraft, "q2", q2Correct);
    const third = completeSession(thirdDraft, quiz);
    expect(third.state.bestScore?.percentage).toBe(100);
  });
});

describe("restartSession", () => {
  it("clears the draft but keeps the best score and feedback mode", () => {
    const quiz = makeQuiz();
    const completed = completeSession(answeredSession(quiz), quiz).state;
    const restarted = restartSession(completed, quiz);
    expect(restarted).toMatchObject({
      status: "in-progress",
      answers: {},
      checkedQuestionIds: [],
      currentQuestionIndex: 0,
      feedbackMode: completed.feedbackMode,
      bestScore: completed.bestScore,
    });
    expect(restarted.lastAttempt).toBeUndefined();
  });
});

describe("question pools", () => {
  const pooledQuiz = QuizDocumentSchema.parse({
    schemaVersion: "1.0",
    id: "pooled-quiz",
    title: "Pooled Quiz",
    settings: { pools: { security: 1 } },
    questions: [
      { id: "always", type: "true-false", prompt: "Always?", correctAnswer: true },
      { id: "p1", type: "true-false", prompt: "P1?", correctAnswer: true, pool: "security" },
      { id: "p2", type: "true-false", prompt: "P2?", correctAnswer: true, pool: "security" },
    ],
  });

  it("draws one question per pool and keeps non-pool questions", () => {
    const state = createSession(pooledQuiz, { contentHash: "hash", seed: "seed-1" });
    expect(state.selectedQuestionIds).toHaveLength(2);
    expect(state.selectedQuestionIds).toContain("always");
    expect(sessionQuestions(state, pooledQuiz).map((question) => question.id)).toEqual(
      state.selectedQuestionIds,
    );
  });

  describe("restoring a damaged selection", () => {
    const state = createSession(pooledQuiz, { contentHash: "hash", seed: "seed-1" });
    const expected = state.selectedQuestionIds;
    const drawn = expected.find((id) => id !== "always") ?? "";
    const other = drawn === "p1" ? "p2" : "p1";

    it.each<[string, unknown]>([
      ["a partial list", [expected[0]]],
      ["an empty list", []],
      ["a reordered list", [...expected].reverse()],
      ["a duplicated id", [...expected, expected[0]]],
      ["an unknown id", [...expected, "ghost"]],
      ["the other pool question", ["always", other]],
      ["both pool questions", ["always", "p1", "p2"]],
      ["non-strings", [1, 2]],
      ["not an array", "always,p1"],
    ])("rebuilds the selection from the seed for %s", (_label, selectedQuestionIds) => {
      const restored = restoreSession(
        { ...JSON.parse(serializeSession(state)), selectedQuestionIds },
        pooledQuiz,
        "hash",
      );
      expect(restored?.selectedQuestionIds).toEqual(expected);
      expect(restored?.seed).toBe("seed-1");
    });

    it("keeps the index inside the rebuilt selection", () => {
      const restored = restoreSession(
        {
          ...JSON.parse(serializeSession(state)),
          selectedQuestionIds: ["always"],
          currentQuestionIndex: 1,
        },
        pooledQuiz,
        "hash",
      );
      expect(restored?.currentQuestionIndex).toBe(1);
      expect(restored === undefined ? [] : sessionQuestions(restored, pooledQuiz)).toHaveLength(2);
    });
  });

  it("restores the same selection and re-draws on retry with a new seed", () => {
    const state = createSession(pooledQuiz, { contentHash: "hash", seed: "seed-1" });
    const restored = restoreSessionFromJson(serializeSession(state), pooledQuiz, "hash");
    expect(restored?.selectedQuestionIds).toEqual(state.selectedQuestionIds);
    const retried = restartSession(state, pooledQuiz, "seed-2");
    expect(retried.seed).toBe("seed-2");
    expect(retried.selectedQuestionIds).toHaveLength(2);
  });

  it("grades only the selected questions", () => {
    const state = createSession(pooledQuiz, { contentHash: "hash", seed: "seed-1" });
    const score = gradeSession(state, pooledQuiz);
    expect(score.results).toHaveLength(2);
    expect(score.maxScore).toBe(2);
  });
});

describe("question shuffling", () => {
  const ids = Array.from({ length: 8 }, (_, index) => `q${index + 1}`);
  function shuffledQuiz(shuffleQuestions: boolean): QuizDocument {
    return QuizDocumentSchema.parse({
      schemaVersion: "1.0",
      id: "shuffled-quiz",
      title: "Shuffled Quiz",
      settings: { shuffleQuestions },
      questions: ids.map((id) => ({ id, type: "true-false", prompt: id, correctAnswer: true })),
    });
  }

  it("keeps document order when shuffleQuestions is off", () => {
    const quiz = shuffledQuiz(false);
    const state = createSession(quiz, { contentHash: "hash", seed: "seed-1" });
    expect(sessionQuestions(state, quiz).map((question) => question.id)).toEqual(ids);
  });

  it("presents a seeded permutation that survives reloads and changes on retry", () => {
    const quiz = shuffledQuiz(true);
    const state = createSession(quiz, { contentHash: "hash", seed: "seed-1" });
    const order = sessionQuestions(state, quiz).map((question) => question.id);
    expect(order).not.toEqual(ids);
    expect([...order].sort()).toEqual([...ids].sort());
    expect(
      createSession(quiz, { contentHash: "hash", seed: "seed-1" }).selectedQuestionIds,
    ).toEqual(order);

    const restored = restoreSessionFromJson(serializeSession(state), quiz, "hash");
    expect(restored === undefined ? [] : sessionQuestions(restored, quiz).map((q) => q.id)).toEqual(
      order,
    );

    const retried = restartSession(state, quiz, "seed-2");
    expect(retried.selectedQuestionIds).not.toEqual(order);
    expect(gradeSession(retried, quiz).results).toHaveLength(ids.length);
  });
});

describe("exam timer", () => {
  it("sets, reports, restores, and clears a deadline", () => {
    const quiz = makeQuiz();
    let state = createSession(quiz, { contentHash: "hash-1" });
    expect(remainingSeconds(state, 1_000)).toBeUndefined();

    state = setDeadline(state, 10_000);
    expect(remainingSeconds(state, 4_000)).toBe(6);
    expect(remainingSeconds(state, 12_000)).toBe(0);
    expect(restoreSessionFromJson(serializeSession(state), quiz, "hash-1")?.deadlineAt).toBe(
      10_000,
    );
    expect(setDeadline(state, undefined).deadlineAt).toBeUndefined();
  });
});

describe("snapshot persistence", () => {
  it("round-trips through serialize/restore", () => {
    const quiz = makeQuiz();
    const state = completeSession(answeredSession(quiz), quiz, {
      completedAt: "2026-12-07T12:00:00.000Z",
    }).state;
    expect(restoreSessionFromJson(serializeSession(state), quiz, "hash-1")).toEqual(state);
  });

  it("rejects malformed snapshots", () => {
    const quiz = makeQuiz();
    expect(restoreSessionFromJson("not json", quiz, "hash-1")).toBeUndefined();
    expect(restoreSession(null, quiz, "hash-1")).toBeUndefined();
    expect(restoreSession({ version: 2 }, quiz, "hash-1")).toBeUndefined();
    expect(
      restoreSession(
        { version: 1, quizSlug: "different-quiz", contentHash: "hash-1" },
        quiz,
        "hash-1",
      ),
    ).toBeUndefined();
  });

  it("resets the draft but keeps history when the content hash changed", () => {
    const quiz = makeQuiz();
    const completed = completeSession(answeredSession(quiz), quiz).state;
    const restored = restoreSession({ ...completed, contentHash: "old-hash" }, quiz, "new-hash");
    expect(restored?.contentHash).toBe("new-hash");
    expect(restored?.answers).toEqual({});
    expect(restored?.checkedQuestionIds).toEqual([]);
    expect(restored?.bestScore).toEqual(completed.bestScore);
  });

  it("filters unknown questions, mismatched answer types, and malformed answers", () => {
    const quiz = makeQuiz();
    const restored = restoreSession(
      {
        version: 1,
        quizSlug: "session-quiz",
        contentHash: "hash-1",
        feedbackMode: "immediate",
        currentQuestionIndex: 0,
        status: "in-progress",
        answers: {
          q1: { type: "single-choice", selectedOptionId: "a" },
          q2: { type: "single-choice", selectedOptionId: "a" },
          ghost: { type: "true-false", selectedBoolean: true },
          bad: { type: "nonsense" },
        },
        checkedQuestionIds: ["q1", "ghost"],
      },
      quiz,
      "hash-1",
    );
    expect(Object.keys(restored?.answers ?? {})).toEqual(["q1"]);
    expect(restored?.checkedQuestionIds).toEqual(["q1"]);
    expect(restored?.feedbackMode).toBe("immediate");
  });
});
