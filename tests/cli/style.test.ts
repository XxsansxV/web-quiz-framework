import { describe, expect, it } from "vitest";
import { stripVTControlCharacters } from "node:util";
import { createStyler, plainStyler, shouldUseColor, stylerFor } from "../../src/cli/style";

const base = { noColorFlag: false, env: {}, isTTY: true };

describe("shouldUseColor", () => {
  it("is on for a plain TTY", () => {
    expect(shouldUseColor(base)).toBe(true);
  });

  it("is off when --no-color is passed", () => {
    expect(shouldUseColor({ ...base, noColorFlag: true })).toBe(false);
  });

  it("is off when NO_COLOR is set", () => {
    expect(shouldUseColor({ ...base, env: { NO_COLOR: "1" } })).toBe(false);
  });

  it("is off when isTTY is false or undefined", () => {
    expect(shouldUseColor({ ...base, isTTY: false })).toBe(false);
    expect(shouldUseColor({ ...base, isTTY: undefined })).toBe(false);
  });

  it('is off when TERM is "dumb"', () => {
    expect(shouldUseColor({ ...base, env: { TERM: "dumb" } })).toBe(false);
  });

  it('is on when FORCE_COLOR is "1" even if isTTY is false', () => {
    expect(shouldUseColor({ ...base, env: { FORCE_COLOR: "1" }, isTTY: false })).toBe(true);
  });

  it("--no-color beats FORCE_COLOR", () => {
    expect(shouldUseColor({ ...base, env: { FORCE_COLOR: "1" }, noColorFlag: true })).toBe(false);
  });
});

describe("createStyler", () => {
  it("returns text unchanged when color is off", () => {
    expect(createStyler(false).error("boom")).toBe("boom");
    expect(createStyler(false)).toBe(plainStyler);
  });

  it("adds code but keeps visible text unchanged when color is on", () => {
    const out = createStyler(true).error("boom");
    expect(out).not.toBe("boom");
    expect(stripVTControlCharacters(out)).toBe("boom");
  });
});

describe("stylerFor", () => {
  it("colors a TTY stream", () => {
    const style = stylerFor({ isTTY: true }, false, {});
    expect(style.error("x")).not.toBe("x");
  });

  it("is plain for a pipe", () => {
    const style = stylerFor({ isTTY: undefined }, false, {});
    expect(style).toBe(plainStyler);
  });

  it("--no-color wins in a TTY", () => {
    const style = stylerFor({ isTTY: true }, true, {});
    expect(style).toBe(plainStyler);
  });

  it("NO_COLOR env wins in a TTY", () => {
    const style = stylerFor({ isTTY: true }, false, { NO_COLOR: "1" });
    expect(style).toBe(plainStyler);
  });

  it('FORCE_COLOR="1" colors a pipe', () => {
    const style = stylerFor({ isTTY: false }, false, { FORCE_COLOR: "1" });
    expect(style.error("x")).not.toBe("x");
  });
});
