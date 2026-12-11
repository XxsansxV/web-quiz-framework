import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { quizToCsv, writeQtiPackage, writeScormPackage } from "../../src/generator/export";
import { QuizDocumentSchema } from "../../src/schema";

const quiz = QuizDocumentSchema.parse({
  schemaVersion: "1.0",
  id: "export-demo",
  title: "Export Demo",
  description: "Interop fixture",
  questions: [
    {
      id: "q1",
      type: "single-choice",
      prompt: "Pick A",
      options: [
        { id: "a", text: "A" },
        { id: "b", text: "B" },
      ],
      correctOptionId: "a",
    },
    {
      id: "q2",
      type: "true-false",
      prompt: "True?",
      correctAnswer: true,
    },
  ],
});

describe("export", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-export-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("exports a flat CSV table", () => {
    const csv = quizToCsv(quiz);
    expect(csv.split("\n")[0]).toBe("id,type,points,prompt,answer");
    expect(csv).toContain("single-choice");
    expect(csv).toContain("true-false");
  });

  it("writes a QTI 2.1 package", () => {
    const outDir = join(dir, "qti");
    const result = writeQtiPackage(quiz, outDir);
    expect(existsSync(join(outDir, "imsmanifest.xml"))).toBe(true);
    expect(existsSync(join(outDir, "assessment-test.xml"))).toBe(true);
    expect(existsSync(join(outDir, "items", "q1.xml"))).toBe(true);
    const item = readFileSync(join(outDir, "items", "q1.xml"), "utf8");
    expect(item).toContain("choiceInteraction");
    expect(item).toContain("correctResponse");
    expect(result.files).toContain("assessment-test.xml");
    expect(readFileSync(join(outDir, "assessment-test.xml"), "utf8")).toContain(
      "assessmentItemRef",
    );
  });

  it("writes a SCORM 1.2 package", () => {
    const outDir = join(dir, "scorm");
    const result = writeScormPackage(quiz, outDir);
    expect(result.files).toContain("imsmanifest.xml");
    expect(readFileSync(join(outDir, "imsmanifest.xml"), "utf8")).toContain("ADL SCORM");
    const html = readFileSync(join(outDir, "index.html"), "utf8");
    expect(html).toContain("Export Demo");
    expect(html).toContain("Answer");
  });

  it("neutralizes spreadsheet formulas in CSV cells", () => {
    const formulaQuiz = QuizDocumentSchema.parse({
      schemaVersion: "1.0",
      id: "formula",
      title: "Formula",
      questions: [
        {
          id: "q1",
          type: "short-answer",
          prompt: '=HYPERLINK("https://evil.example","click")',
          acceptedAnswers: ["@SUM(1)"],
        },
      ],
    });
    const row = quizToCsv(formulaQuiz).split("\n")[1] ?? "";
    expect(row).toContain(`"'=HYPERLINK(""https://evil.example"",""click"")"`);
    expect(row).toContain("'@SUM(1)");
    expect(row).toContain(",1,");
  });
});
