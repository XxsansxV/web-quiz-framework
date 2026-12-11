import { describe, expect, it } from "vitest";
import { capitalize, formatNumber } from "../../src/client/format";

describe("formatNumber", () => {
  it("rounds points to at most two decimals", () => {
    expect(formatNumber(0.6666666)).toBe("0.67");
    expect(formatNumber(1.5)).toBe("1.5");
    expect(formatNumber(2)).toBe("2");
  });
});

describe("capitalize", () => {
  it("title-cases metadata values", () => {
    expect(capitalize("beginner")).toBe("Beginner");
    expect(capitalize("")).toBe("");
  });
});
