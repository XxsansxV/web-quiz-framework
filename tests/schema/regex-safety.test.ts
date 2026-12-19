import { describe, expect, it } from "vitest";
import {
  MAX_REGEX_PATTERN_LENGTH,
  MAX_REPEAT_COUNT,
  MAX_VARIABLE_REPEATS,
  unsafeRegexReason,
} from "../../src/schema/regex-safety";
import { MAX_REGEX_INPUT_LENGTH } from "../../src/schema/constants";

/** Patterns authors really write: all must stay allowed. */
const SAFE: readonly string[] = [
  "^foo\\d+$",
  "^\\d{3}-\\d{4}$",
  "^(?:443|8443)$",
  "^(yes|no)$",
  "^colou?r$",
  "^[a-z]+(?:-[a-z]+)?$",
  "^https?://[^\\s]+$",
  "^\\s*chmod\\s+755\\s*$",
  "^(?:GET|POST|PUT|DELETE)$",
  "^[0-9a-f]{40}$",
  "^(ab){3}$",
  "^v\\d+\\.\\d+\\.\\d+$",
  "^(?<major>\\d+)\\.(?<minor>\\d+)$",
  "^(?=.*\\d)[a-z0-9]+$",
  "^(?!no$).+$",
  "^a{2,5}$",
  "^[(+*)]+$",
  "^\\(\\d+\\)$",
  "^x{$",
  "^.*foo.*$",
];

/** Patterns known to backtrack catastrophically, or close relatives. */
const UNSAFE: readonly [string, RegExp][] = [
  ["^(a+)+$", /repeat/],
  ["^(a*)*$", /repeat/],
  ["^(a?){20}a{20}$", /repeat/],
  ["^(\\w+\\s?)*$", /repeat/],
  ["^(a|aa)+$", /alternatives/],
  ["^(a|a?)+$", /repeat|alternatives/],
  ["^((ab)*)+$", /repeat/],
  ["^(?:(?:a+))+$", /repeat/],
  ["^(.*a){12}$", /repeat/],
  ["^([a-z]+)*@x$", /repeat/],
  ["(a+){2,}", /repeat/],
  ["^(a)\\1$", /backreference/],
  ["^(?<x>a)\\k<x>$", /backreference/],
  ["^a{1000}$", /larger than/],
  ["^a{1,100000}$", /larger than/],
  ["^.*.*.*.*$", /unbounded/],
  ["^a+b+c+d+$", /unbounded/],
  ["a".repeat(MAX_REGEX_PATTERN_LENGTH + 1), /longer than/],
  ["^" + "a?".repeat(30) + "a{30}$", /variable/],
  ["^" + "a{0,1}".repeat(30) + "$", /variable/],
  ["^" + "a??".repeat(20) + "$", /variable/],
  ["^" + "a{0,100}".repeat(4) + "b$", /variable/],
  ["^" + "(a?)".repeat(30) + "$", /variable/],
  ["^" + "(a|aa)?".repeat(20) + "b$", /alternatives/],
  ["^" + "(a|aa)".repeat(25) + "b$", /alternatives/],
];

describe("unsafeRegexReason", () => {
  it.each(SAFE)("allows %s", (pattern) => {
    expect(() => new RegExp(pattern)).not.toThrow();
    expect(unsafeRegexReason(pattern)).toBeUndefined();
  });

  it.each(UNSAFE)("rejects %s", (pattern, reason) => {
    expect(unsafeRegexReason(pattern)).toMatch(reason);
  });

  it(`allows repeat counts up to ${MAX_REPEAT_COUNT}`, () => {
    expect(unsafeRegexReason(`^a{${MAX_REPEAT_COUNT}}$`)).toBeUndefined();
    expect(unsafeRegexReason(`^a{${MAX_REPEAT_COUNT + 1}}$`)).toBeDefined();
  });

  it(`allows up to ${MAX_VARIABLE_REPEATS} variable repeats`, () => {
    expect(unsafeRegexReason("^[a-z]+(?:-[a-z]+)?$")).toBeUndefined();
    expect(unsafeRegexReason("^" + "a?".repeat(MAX_VARIABLE_REPEATS + 1) + "$")).toBeDefined();
  });

  it("ignores quantifier characters inside classes and escapes", () => {
    expect(unsafeRegexReason("^([+*]\\+)+$")).toBeUndefined();
    expect(unsafeRegexReason("^(\\(a\\))+$")).toBeUndefined();
  });

  it("does not choke on malformed input (new RegExp reports those)", () => {
    for (const pattern of ["(", ")", "[", "\\", "(?<", "a{", "+", "(?"]) {
      expect(() => unsafeRegexReason(pattern)).not.toThrow();
    }
  });

  it("every allowed pattern stays fast on hostile input of the capped length", () => {
    const inputs = [
      "a".repeat(MAX_REGEX_INPUT_LENGTH - 1) + "!",
      "ab".repeat(MAX_REGEX_INPUT_LENGTH / 2 - 1) + "!",
      " ".repeat(MAX_REGEX_INPUT_LENGTH),
      "1".repeat(MAX_REGEX_INPUT_LENGTH),
    ];
    for (const pattern of SAFE) {
      const regex = new RegExp(pattern, "i");
      const started = performance.now();
      for (const input of inputs) {
        regex.test(input);
      }
      expect(performance.now() - started, pattern).toBeLessThan(250);
    }
  });
});
