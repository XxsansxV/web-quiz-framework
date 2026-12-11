import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { compileQuiz } from "../../src/content";
import { QuizDocumentSchema, type QuizDocument } from "../../src/schema";

function quizWithPrompt(prompt: string): QuizDocument {
  return QuizDocumentSchema.parse({
    schemaVersion: "1.0",
    id: "content-quiz",
    title: "Content Quiz",
    questions: [{ id: "q1", type: "true-false", prompt, correctAnswer: true }],
  });
}

describe("compileQuiz", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wqf-content-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("compiles GFM, KaTeX, and Shiki at build time", async () => {
    const quiz = quizWithPrompt(
      [
        "**bold** and a table:",
        "",
        "| a | b |",
        "| - | - |",
        "| 1 | 2 |",
        "",
        "Math: $a^2 + \\frac{1}{2}$",
        "",
        "```ts",
        "const x = 1;",
        "```",
      ].join("\n"),
    );
    const result = await compileQuiz(quiz, { sourceDir: dir });
    const html = result.quiz.questions[0]?.prompt ?? "";

    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<table>");
    expect(html).toContain('class="katex"');
    expect(html).toContain("<math");
    expect(html).toContain('class="shiki');
    expect(html).toContain("--shiki-light");
    expect(result.issues).toEqual([]);
  });

  it("neutralizes XSS payloads", async () => {
    const quiz = quizWithPrompt(
      [
        "<script>alert(1)</script>",
        "",
        '<img src="x" onerror="alert(1)" />',
        "",
        "[click](javascript:alert(1))",
        "",
        '<iframe src="https://example.com"></iframe>',
        "",
        '<object data="x"></object>',
        "",
        '<embed src="x" />',
        "",
        '<form action="x"><input type="text" /></form>',
        "",
        '<span style="background:url(javascript:alert(1))">styled</span>',
      ].join("\n"),
    );
    const result = await compileQuiz(quiz, { sourceDir: dir });
    const html = result.quiz.questions[0]?.prompt ?? "";

    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/onerror/i);
    expect(html).not.toMatch(/javascript:/i);
    expect(html).not.toMatch(/<iframe/i);
    expect(html).not.toMatch(/<object/i);
    expect(html).not.toMatch(/<embed/i);
    expect(html).not.toMatch(/<form/i);
    expect(html).not.toContain("url(javascript");
  });

  it("compiles every rich-text field and preserves answer keys", async () => {
    const quiz = QuizDocumentSchema.parse({
      schemaVersion: "1.0",
      id: "rich-quiz",
      title: "Rich Quiz",
      intro: "Intro **markdown**",
      questions: [
        {
          id: "q1",
          type: "long-answer",
          prompt: "Prompt **one**",
          points: 2,
          hint: "Hint **two**",
          explanation: "Explanation **three**",
          sampleAnswer: "Sample **four**",
          rubric: [{ id: "r1", criterion: "Criterion **five**", points: 2 }],
          minWords: 1,
        },
      ],
    });
    const result = await compileQuiz(quiz, { sourceDir: dir });
    expect(result.quiz.intro).toContain("<strong>markdown</strong>");
    expect(result.quiz.questions[0]).toMatchObject({
      id: "q1",
      type: "long-answer",
      points: 2,
      minWords: 1,
    });
    const question = result.quiz.questions[0];
    if (question?.type !== "long-answer") {
      throw new Error("expected a long-answer question");
    }
    expect(question.prompt).toContain("<strong>one</strong>");
    expect(question.hint).toContain("<strong>two</strong>");
    expect(question.explanation).toContain("<strong>three</strong>");
    expect(question.sampleAnswer).toContain("<strong>four</strong>");
    expect(question.rubric?.[0]?.criterion).toContain("<strong>five</strong>");
  });

  it("resolves, hashes, and rewrites relative media assets", async () => {
    writeFileSync(join(dir, "image.png"), "fake-image-bytes");
    const quiz = quizWithPrompt(
      '![alt](./image.png)\n\n<audio controls src="./image.png"></audio>',
    );
    const first = await compileQuiz(quiz, { sourceDir: dir });
    const html = first.quiz.questions[0]?.prompt ?? "";

    expect(first.issues).toEqual([]);
    expect(first.assets).toHaveLength(1);
    const asset = first.assets[0];
    expect(asset?.sourcePath).toBe(join(dir, "image.png"));
    expect(asset?.targetPath).toMatch(/^assets\/media\/content-quiz\/[0-9a-f]{8}-image\.png$/);
    expect(html).toContain(`src="../../assets/media/content-quiz/`);
    expect(html.match(/src="\.\/image\.png"/)).toBeNull();

    const second = await compileQuiz(quiz, { sourceDir: dir });
    expect(second.assets).toEqual(first.assets);
  });

  it("reports missing media assets", async () => {
    const quiz = quizWithPrompt("![alt](./missing.png)");
    const result = await compileQuiz(quiz, { sourceDir: dir });
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.code).toBe("E_MEDIA_NOT_FOUND");
    expect(result.assets).toEqual([]);
  });

  it("leaves absolute and remote URLs untouched", async () => {
    const quiz = quizWithPrompt(
      "![remote](https://example.com/a.png)\n\n![absolute](/assets/b.png)",
    );
    const result = await compileQuiz(quiz, { sourceDir: dir });
    const html = result.quiz.questions[0]?.prompt ?? "";
    expect(html).toContain('src="https://example.com/a.png"');
    expect(html).toContain('src="/assets/b.png"');
    expect(result.assets).toEqual([]);
  });

  describe("media path safety", () => {
    function codes(result: { issues: { code: string }[] }): string[] {
      return result.issues.map((issue) => issue.code);
    }

    it("rejects absolute paths and paths that leave the asset root", async () => {
      const quizDir = join(dir, "quizzes");
      mkdirSync(quizDir);
      writeFileSync(join(dir, "secret.png"), "secret");
      const quiz = quizWithPrompt(
        ["![a](/etc/passwd.png)", "", "![b](../secret.png)", "", '<img src="../secret.png">'].join(
          "\n",
        ),
      );
      const result = await compileQuiz(quiz, { sourceDir: quizDir, assetRoot: quizDir });
      expect(result.assets).toEqual([]);
      expect(codes(result)).toEqual([
        "E_MEDIA_OUTSIDE_ROOT",
        "E_MEDIA_OUTSIDE_ROOT",
        "E_MEDIA_OUTSIDE_ROOT",
      ]);
    });

    it("rejects files that are not media", async () => {
      writeFileSync(join(dir, "notes.txt"), "text");
      const result = await compileQuiz(quizWithPrompt("![x](./notes.txt)"), { sourceDir: dir });
      expect(result.assets).toEqual([]);
      expect(codes(result)).toEqual(["E_MEDIA_TYPE"]);
    });

    it("rejects symlinks that lead outside the asset root", async () => {
      const quizDir = join(dir, "quizzes");
      mkdirSync(quizDir);
      writeFileSync(join(dir, "outside.png"), "secret");
      symlinkSync(join(dir, "outside.png"), join(quizDir, "link.png"));
      const result = await compileQuiz(quizWithPrompt("![x](./link.png)"), {
        sourceDir: quizDir,
        assetRoot: quizDir,
      });
      expect(result.assets).toEqual([]);
      expect(codes(result)).toEqual(["E_MEDIA_OUTSIDE_ROOT"]);
    });

    it("allows shared assets elsewhere inside the asset root", async () => {
      mkdirSync(join(dir, "nested"));
      mkdirSync(join(dir, "assets"));
      writeFileSync(join(dir, "assets", "shared.png"), "png");
      const result = await compileQuiz(quizWithPrompt("![x](../assets/shared.png)"), {
        sourceDir: join(dir, "nested"),
        assetRoot: dir,
      });
      expect(result.issues).toEqual([]);
      expect(result.assets).toHaveLength(1);
    });

    it("finds files whose names contain spaces", async () => {
      writeFileSync(join(dir, "my image.png"), "png");
      const result = await compileQuiz(quizWithPrompt("![x](<./my image.png>)"), {
        sourceDir: dir,
      });
      expect(result.issues).toEqual([]);
      expect(result.assets[0]?.targetPath).toMatch(/-my-image\.png$/);
    });
  });

  it("renders unknown code languages as plain text with a warning", async () => {
    const quiz = quizWithPrompt(["```notalang", "x = 1", "```"].join("\n"));
    const result = await compileQuiz(quiz, { sourceDir: dir });
    expect(result.quiz.questions[0]?.prompt).toContain('class="shiki');
    expect(result.issues).toEqual([
      expect.objectContaining({ severity: "warning", code: "W_UNKNOWN_CODE_LANGUAGE" }),
    ]);
  });

  it("highlights code inside terminal-output options", async () => {
    const quiz = QuizDocumentSchema.parse({
      schemaVersion: "1.0",
      id: "terminal",
      title: "Terminal",
      questions: [
        {
          id: "q1",
          type: "terminal-output",
          prompt: "Output?",
          command: "cat main.rs",
          options: [
            { id: "a", text: "```rust\nfn main() {}\n```" },
            { id: "b", text: "nothing" },
          ],
          correctOptionId: "a",
        },
      ],
    });
    const result = await compileQuiz(quiz, { sourceDir: dir });
    expect(result.issues).toEqual([]);
  });

  describe("cloze prompts", () => {
    function clozeQuiz(prompt: string, blankIds: string[]): QuizDocument {
      return QuizDocumentSchema.parse({
        schemaVersion: "1.0",
        id: "cloze",
        title: "Cloze",
        questions: [
          {
            id: "q1",
            type: "cloze",
            prompt,
            blanks: blankIds.map((id) => ({ id, acceptedAnswers: ["x"] })),
          },
        ],
      });
    }

    it("compiles the prompt as one document so formatting can span a blank", async () => {
      const result = await compileQuiz(clozeQuiz("**The {{port}} port** is open.", ["port"]), {
        sourceDir: dir,
      });
      const html = result.quiz.questions[0]?.prompt ?? "";
      expect(html).toContain(
        '<strong>The <span class="wqf-cloze__blank" data-wqf-blank="port">____</span> port</strong>',
      );
      expect(html).not.toContain("**");
      expect(result.issues).toEqual([]);
    });

    it("keeps markers inside code literal and reports blanks that only appear there", async () => {
      const result = await compileQuiz(
        clozeQuiz("Fill {{a}}. Template syntax: `{{b}}`", ["a", "b"]),
        { sourceDir: dir },
      );
      const html = result.quiz.questions[0]?.prompt ?? "";
      expect(html).toContain('data-wqf-blank="a"');
      expect(html).toContain("<code>{{b}}</code>");
      expect(result.issues.map((issue) => issue.code)).toEqual(["E_CLOZE_BLANK_NOT_RENDERED"]);
    });

    it("keeps paragraphs and lists intact", async () => {
      const result = await compileQuiz(clozeQuiz("First {{a}}.\n\n- item {{b}}", ["a", "b"]), {
        sourceDir: dir,
      });
      const html = result.quiz.questions[0]?.prompt ?? "";
      expect(html).toMatch(/<p>First <span[^>]*data-wqf-blank="a"/);
      expect(html).toMatch(/<li>item <span[^>]*data-wqf-blank="b"/);
    });
  });

  it("keeps KaTeX's inline SVG and rejects styles that could overlay the page", async () => {
    const math = await compileQuiz(quizWithPrompt("$$\\sqrt{x} \\xrightarrow{abc}$$"), {
      sourceDir: dir,
    });
    const mathHtml = math.quiz.questions[0]?.prompt ?? "";
    expect(mathHtml).toContain("<svg");
    expect(mathHtml).toContain("<path d=");

    const evil = await compileQuiz(
      quizWithPrompt(
        [
          '<span style="position:fixed;inset:0;z-index:99">cover</span>',
          '<span style="position:relative;top:-9999em">far</span>',
          '<span style="display:block;transform:scale(9)">big</span>',
          '<span style="color:red">fine</span>',
          '<svg><script>alert(1)</script><path d="M0 0" onclick="alert(1)"/><foreignObject/></svg>',
        ].join(" "),
      ),
      { sourceDir: dir },
    );
    const html = evil.quiz.questions[0]?.prompt ?? "";
    expect(html).not.toMatch(/position:fixed|z-index|9999em|transform|display:block/);
    expect(html).toContain('style="color:red"');
    expect(html).not.toMatch(/<script|onclick|foreignObject/i);
  });
});

describe("table scroll wrapper", () => {
  it("wraps tables in a scroll container and keeps only that wrapper class", async () => {
    const { compileRichText } = await import("../../src/content/compiler");
    const html = await compileRichText(
      '| a | b |\n|---|---|\n| 1 | 2 |\n\n<div class="wqf-table-scroll evil" onclick="x">raw</div>',
    );
    expect(html).toContain('<div class="wqf-table-scroll"><table>');
    expect(html).not.toContain("evil");
    expect(html).not.toContain("onclick");
  });
});
