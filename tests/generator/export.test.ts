import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { quizToCsv, writeScormPackage } from "../../src/generator/export";
import { writeQtiPackage } from "../../src/generator/qti";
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

  it("writes a QTI 2.1 package", async () => {
    const outDir = join(dir, "qti");
    const result = await writeQtiPackage(quiz, outDir, { sourceDir: dir });
    expect(existsSync(join(outDir, "imsmanifest.xml"))).toBe(true);
    expect(existsSync(join(outDir, "assessment-test.xml"))).toBe(true);
    expect(existsSync(join(outDir, "items", "Q_q1.xml"))).toBe(true);
    const item = readFileSync(join(outDir, "items", "Q_q1.xml"), "utf8");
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

  it("escapes literal HTML tags in CSV prompts and answers for Anki", () => {
    const htmlQuiz = QuizDocumentSchema.parse({
      schemaVersion: "1.0",
      id: "html-tags",
      title: "HTML Tags",
      questions: [
        {
          id: "q1",
          type: "short-answer",
          prompt: "What does <h1> do?",
          acceptedAnswers: ["Tom & Jerry <b>"],
        },
        {
          id: "q2",
          type: "short-answer",
          prompt: "String \\<h2\\> in Markdown",
          acceptedAnswers: ["<h2>"],
        },
      ],
    });
    const csv = quizToCsv(htmlQuiz);
    expect(csv).toContain("What does &lt;h1&gt; do?");
    expect(csv).toContain("Tom &amp; Jerry &lt;b&gt;");
    expect(csv).toContain("String &lt;h2&gt;");
    expect(csv).not.toContain("<h1>");
    expect(csv).not.toContain("<h2>");
  });

  it("exports QTI with valid identifiers, compiled content, settings, and scoring", async () => {
    writeFileSync(join(dir, "diagram.png"), "png");
    const rich = QuizDocumentSchema.parse({
      schemaVersion: "1.0",
      id: "rich",
      title: "Rich & <QTI>",
      settings: { shuffleOptions: true, shuffleQuestions: true },
      questions: [
        {
          id: "1st",
          type: "multi-select",
          prompt: "**Pick** $x^2$ ![d](diagram.png)",
          scoring: "partial",
          options: [
            { id: "a b", text: "`A`" },
            { id: "2", text: "B" },
            { id: "c", text: "C" },
          ],
          correctOptionIds: ["a b", "2"],
        },
        {
          id: "fill",
          type: "cloze",
          prompt: "Port {{port}} uses {{proto}}.",
          scoring: "exact",
          blanks: [
            { id: "port", acceptedAnswers: ["443"] },
            { id: "proto", acceptedAnswers: ["HTTPS", "TLS"], caseSensitive: true },
          ],
        },
        {
          id: "pairs",
          type: "matching",
          prompt: "Match.",
          scoring: "partial",
          pairs: [
            { id: "p1", left: "a", right: "1" },
            { id: "p2", left: "b", right: "2" },
          ],
          distractors: ["3"],
        },
        {
          id: "order",
          type: "ordering",
          prompt: "Order.",
          scoring: "partial",
          items: [
            { id: "x", text: "X" },
            { id: "y", text: "Y" },
          ],
        },
        {
          id: "short",
          type: "short-answer",
          prompt: "Header?",
          acceptedAnswers: ["Content-Type", "a < b"],
        },
      ],
    });
    const outDir = join(dir, "rich-qti");
    const result = await writeQtiPackage(rich, outDir, { sourceDir: dir });
    const read = (file: string): string => readFileSync(join(outDir, file), "utf8");

    expect(result.issues).toEqual([]);
    expect(result.files).toContain("items/Q_1st.xml");
    expect(result.files.some((file) => /^media\/.+-diagram\.png$/.test(file))).toBe(true);

    const multi = read("items/Q_1st.xml");
    expect(multi).toContain('shuffle="true"');
    expect(multi).toContain(
      '<simpleChoice identifier="O_a_b"><p><code>A</code></p></simpleChoice>',
    );
    expect(multi).toContain('<mapEntry mapKey="O_c" mappedValue="-0.5"/>');
    expect(multi).toContain("<strong>Pick</strong>");
    expect(multi).toContain('<math xmlns="http://www.w3.org/1998/Math/MathML">');
    expect(multi).toMatch(/<img src="\.\.\/media\/[^"]+-diagram\.png" alt="d" \/>/);
    expect(multi).not.toMatch(/style=|data-|katex-html/);

    const cloze = read("items/Q_fill.xml");
    expect(cloze).toContain(
      'Port <textEntryInteraction responseIdentifier="RESPONSE_port" expectedLength="15"></textEntryInteraction> uses',
    );
    expect(cloze).toContain('<mapEntry mapKey="TLS" mappedValue="1" caseSensitive="true"/>');
    expect(cloze).toContain('<equal toleranceMode="exact">');

    const matching = read("items/Q_pairs.xml");
    expect(matching).toContain('baseType="directedPair"');
    expect(matching).toContain('<mapEntry mapKey="L_p1 R_p1" mappedValue="0.5"/>');
    expect(matching).toContain('identifier="R_distractor-1"');

    const ordering = read("items/Q_order.xml");
    expect(ordering).toContain('<orderInteraction responseIdentifier="RESPONSE" shuffle="true">');
    expect(ordering).toContain('<index n="2">');

    expect(read("items/Q_short.xml")).toContain('mapKey="a &lt; b"');

    const test = read("assessment-test.xml");
    expect(test).toContain('identifier="T_rich" title="Rich &amp; &lt;QTI&gt;"');
    expect(test).toContain('<ordering shuffle="true" />');

    const idMap = JSON.parse(read("wqf-id-map.json")) as {
      items: Record<string, { question: string; choices: Record<string, string> }>;
    };
    expect(idMap.items["Q_1st"]).toEqual({
      question: "1st",
      choices: { O_a_b: "a b", O_2: "2", O_c: "c" },
    });
  });

  it("does not write a QTI package when media is missing", async () => {
    const missing = QuizDocumentSchema.parse({
      schemaVersion: "1.0",
      id: "missing",
      title: "Missing",
      questions: [
        {
          id: "q1",
          type: "true-false",
          prompt: "![x](nope.png)",
          correctAnswer: true,
        },
      ],
    });
    const outDir = join(dir, "missing-qti");
    const result = await writeQtiPackage(missing, outDir, { sourceDir: dir });
    expect(result.files).toEqual([]);
    expect(result.issues.map((issue) => issue.code)).toContain("E_MEDIA_NOT_FOUND");
    expect(existsSync(outDir)).toBe(false);
  });
});
