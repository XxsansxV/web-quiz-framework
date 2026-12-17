import { describe, expect, it } from "vitest";
import { stripVTControlCharacters } from "node:util";
import { createStyler, plainStyler } from "../../src/cli/style";
import { formatCliError, formatDiagnosticStyled } from "../../src/cli/format";
import type { Diagnostic } from "../../src/parsers/diagnostics";
import { formatDiagnostic } from "../../src/parsers/diagnostics";

const d: Diagnostic = {
  severity: "error",
  code: 'console.log("sample code")',
  message: "diagnostic message here",
};

describe("formatDiagnosticStyled", () => {
  it("should not change the raw content of the diagnostic when styled", () => {
    expect(stripVTControlCharacters(formatDiagnosticStyled(d, createStyler(true)))).toBe(
      formatDiagnostic(d),
    );
  });
  it("should not change the raw content of a diagnostic with a file and path when styled", () => {
    expect(
      stripVTControlCharacters(
        formatDiagnosticStyled(
          { ...d, file: "helloworld.ts", line: 67, column: 69, path: "test/what/helloworld.ts" },
          createStyler(true),
        ),
      ),
    ).toBe(
      formatDiagnostic({
        ...d,
        file: "helloworld.ts",
        line: 67,
        column: 69,
        path: "test/what/helloworld.ts",
      }),
    );
  });
  it("should not change the raw content of a diagnostic with a file when styled", () => {
    expect(
      stripVTControlCharacters(
        formatDiagnosticStyled(
          { ...d, file: "helloworld.ts", line: 67, column: 69 },
          createStyler(true),
        ),
      ),
    ).toBe(formatDiagnostic({ ...d, file: "helloworld.ts", line: 67, column: 69 }));
  });
  it("should not change the raw content of a diagnostic with severity: warning when styled", () => {
    expect(
      stripVTControlCharacters(
        formatDiagnosticStyled({ ...d, severity: "warning" }, createStyler(true)),
      ),
    ).toBe(formatDiagnostic({ ...d, severity: "warning" }));
  });
  it("should not change the raw content of a diagnostic with severity: info when styled", () => {
    expect(
      stripVTControlCharacters(
        formatDiagnosticStyled({ ...d, severity: "info" }, createStyler(true)),
      ),
    ).toBe(formatDiagnostic({ ...d, severity: "info" }));
  });
  it("should not change raw content of a diagnostic when using plainStyler", () => {
    expect(formatDiagnosticStyled(d, plainStyler)).toBe(formatDiagnostic(d));
  });
  it("should contain (\\u001b[) with color on and severity: error", () => {
    expect(formatDiagnosticStyled(d, createStyler(true))).toContain("\u001b[");
  });
});

describe("formatCliError", () => {
  it("renders a prefixed, newline-terminated line without a styler", () => {
    expect(formatCliError("build", "boom", plainStyler)).toBe("wqf build: boom\n");
  });

  it("keeps the visible text unchanged when styled", () => {
    const out = formatCliError("build", "boom", createStyler(true));
    expect(stripVTControlCharacters(out)).toBe("wqf build: boom\n");
  });

  it("colors only the prefix, leaving the message and newline outside the style", () => {
    const out = formatCliError("build", "boom", createStyler(true));
    expect(out).toContain("\u001b[");
    expect(out.endsWith(" boom\n")).toBe(true);
  });
});
