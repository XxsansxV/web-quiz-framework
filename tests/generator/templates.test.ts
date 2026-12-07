import { describe, expect, it } from "vitest";
import { embedJson, escapeHtml } from "../../src/generator";
import { wqfSanitizeSchema } from "../../src/content";

describe("embedJson", () => {
  it("escapes script-breaking characters", () => {
    const embedded = embedJson({ title: "</script><script>alert(1)</script>" });
    expect(embedded).not.toContain("</script>");
    expect(embedded).not.toContain("<script>");
    expect(embedded).toContain("\\u003c");
  });

  it("round-trips as JSON", () => {
    const value = { a: "<b>&", "line\u2028sep": true };
    expect(JSON.parse(embedJson(value))).toEqual(value);
  });
});

describe("escapeHtml", () => {
  it("escapes element and attribute metacharacters", () => {
    expect(escapeHtml('<a href="x">&\'</a>')).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;",
    );
  });
});

describe("sanitize schema", () => {
  it("keeps media tag names in the allowlist", () => {
    for (const tag of ["img", "audio", "video", "source", "figure", "math"]) {
      expect(wqfSanitizeSchema.tagNames).toContain(tag);
    }
  });
});
