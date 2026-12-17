import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runExport } from "../../src/cli/commands/export";
import { runImport } from "../../src/cli/commands/import";
import { createStyler } from "../../src/cli/style";

const ESCAPE = "\u001b[";

describe("styled error messages", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-errors-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  describe("wqf import", () => {
    it("colors the prefix when a color styler is given", () => {
      const input = join(dir, "cards.pdf");
      writeFileSync(input, "x");
      let errors = "";
      expect(
        runImport(input, { style: createStyler(true), writeError: (text) => (errors += text) }),
      ).toBe(1);
      expect(errors).toContain(ESCAPE);
      expect(errors).toContain("unsupported file type");
    });

    it("stays plain by default", () => {
      const input = join(dir, "cards.pdf");
      writeFileSync(input, "x");
      let errors = "";
      runImport(input, { writeError: (text) => (errors += text) });
      expect(errors).toBe(
        'wqf import: unsupported file type ".pdf"; expected .csv, .txt, or .tsv\n',
      );
    });

    it("never colors the imported quiz on stdout", () => {
      const input = join(dir, "cards.csv");
      writeFileSync(input, "question,answer\nWhat is 1+1?,2\n");
      let content = "";
      expect(
        runImport(input, { style: createStyler(true), write: (text) => (content += text) }),
      ).toBe(0);
      expect(content).not.toContain(ESCAPE);
      expect(() => JSON.parse(content)).not.toThrow();
    });
  });

  describe("wqf export", () => {
    it("colors the prefix when a color styler is given", async () => {
      const input = join(dir, "broken.json");
      writeFileSync(input, "{ not json }");
      let errors = "";
      expect(
        await runExport(input, {
          format: "csv",
          style: createStyler(true),
          writeError: (text) => (errors += text),
        }),
      ).toBe(1);
      expect(errors).toContain(ESCAPE);
      expect(errors).toContain("is not a valid quiz");
    });

    it("stays plain by default", async () => {
      const input = join(dir, "broken.json");
      writeFileSync(input, "{ not json }");
      let errors = "";
      await runExport(input, { format: "csv", writeError: (text) => (errors += text) });
      expect(errors).toBe(`wqf export: ${input} is not a valid quiz\n`);
    });
  });
});
