import { describe, expect, it } from "vitest";
import { verifyQuizPassword } from "../../src/engine";

describe("verifyQuizPassword", () => {
  const cases: ReadonlyArray<
    readonly [label: string, candidate: string, secret: string, expected: boolean]
  > = [
    ["returns true when candidate and secret matches", "Привет", "Привет", true],
    ["returns false when candidate is wrong", "Пака пака", "Привет", false],
    ["returns false when only difference is case", "hAhA", "HaHa", false],
    ["returns false when leading space are different", " space", "space", false],
    ["returns false when trailing space are different", "space ", "space", false],
    ["returns false when internal spacing differs", "space  here", "space here", false],
    ["returns false when candidate is empty", "", "-_-", false],
    ["returns false when secret is empty", "-_-", "", false],
    ["returns false when secret and candidate are empty", "", "", false],
    ["returns true on NFC equivalence", "caf\u00e9", "cafe\u0301", true],
  ];

  for (const [label, candidate, secret, expected] of cases) {
    it(label, () => {
      expect(verifyQuizPassword(candidate, secret)).toBe(expected);
    });
  }
});
