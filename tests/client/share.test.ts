import { describe, expect, it } from "vitest";
import {
  decodeSharedResult,
  encodeSharedResult,
  sharedResultFromHash,
  sharedResultUrl,
  type SharedResult,
} from "../../src/client/share";

const result: SharedResult = {
  v: 1,
  quiz: "demo-quiz",
  title: "Demo Quiz",
  score: 2,
  maxScore: 4,
  percentage: 50,
  passed: false,
  completedAt: "2026-12-07T12:00:00.000Z",
  results: [{ id: "q1", status: "correct", points: 1, max: 1 }],
};

describe("shared results", () => {
  it("round-trips through base64url", () => {
    expect(decodeSharedResult(encodeSharedResult(result))).toEqual(result);
  });

  it("emits URL-safe characters only", () => {
    expect(encodeSharedResult(result)).not.toMatch(/[+/=]/);
  });

  it("reads the payload from a URL hash", () => {
    expect(sharedResultFromHash(`#wqf-result=${encodeSharedResult(result)}`)).toEqual(result);
    expect(sharedResultFromHash("#other=1")).toBeUndefined();
    expect(sharedResultFromHash("")).toBeUndefined();
  });

  it("rejects malformed payloads", () => {
    expect(decodeSharedResult("not-base64!!")).toBeUndefined();
    expect(decodeSharedResult(btoa("{}"))).toBeUndefined();
    expect(decodeSharedResult(btoa(JSON.stringify({ v: 2 })))).toBeUndefined();
  });

  it("builds a share URL", () => {
    expect(sharedResultUrl("https://example.com/quizzes/demo/", result)).toContain(
      "https://example.com/quizzes/demo/#wqf-result=",
    );
  });

  it("rejects payloads with malformed question entries", () => {
    for (const results of [[null], [{ id: "q1", status: "hacked", points: 1, max: 1 }], [{}]]) {
      expect(decodeSharedResult(encodeSharedResult({ ...result, results } as SharedResult))).toBe(
        undefined,
      );
    }
    expect(decodeSharedResult(btoa(JSON.stringify({ ...result, score: "1e999" })))).toBeUndefined();
  });
});
