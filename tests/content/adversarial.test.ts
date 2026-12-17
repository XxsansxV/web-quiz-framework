import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compileQuiz, compileRichText } from "../../src/content";
import { parseQuizMarkdown } from "../../src/parsers/markdown";
import { QuizDocumentSchema, type QuizDocument } from "../../src/schema";

/**
 * Hostile quiz content: every payload must come out of the build pipeline as
 * inert HTML, in every rich-text field, without hanging the build.
 */

/** Payloads that try to run script, load a page, or restyle the site. */
const PAYLOADS: readonly string[] = [
  "<script>alert(1)</script>",
  "<SCRIPT SRC=//evil.example/x.js></SCRIPT>",
  '<img src=x onerror="alert(1)">',
  "<img src=x oNeRrOr=alert(1)>",
  '<svg onload="alert(1)"><circle r="1"/></svg>',
  '<svg><animate attributeName="href" values="javascript:alert(1)"/></svg>',
  '<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>',
  '<svg><use href="data:image/svg+xml,<svg id=x onload=alert(1)>#x"/></svg>',
  "<math><mtext><table><mglyph><style><img src=x onerror=alert(1)></style></mglyph></table></mtext></math>",
  '<math href="javascript:alert(1)"><mi>x</mi></math>',
  '<a href="JaVaScRiPt:alert(1)">mixed case</a>',
  '<a href="&#106;avascript:alert(1)">entity</a>',
  '<a href="java\tscript:alert(1)">tab</a>',
  '<a href=" javascript:alert(1)">leading space</a>',
  '<a href="vbscript:msgbox(1)">vb</a>',
  '<a href="data:text/html,<script>alert(1)</script>">data</a>',
  "[md link](javascript:alert(1))",
  "[ref link][evil]\n\n[evil]: javascript:alert(1)",
  "<javascript:alert(1)>",
  '![img](javascript:alert(1) "t")',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  '<object data="javascript:alert(1)"></object>',
  '<embed src="javascript:alert(1)">',
  '<form action="https://evil.example"><button formaction="javascript:alert(1)">go</button></form>',
  '<input autofocus onfocus="alert(1)">',
  '<base href="https://evil.example/">',
  '<meta http-equiv="refresh" content="0;url=https://evil.example">',
  '<link rel="stylesheet" href="https://evil.example/x.css">',
  "<style>body{display:none}</style>",
  '<div style="position:fixed;inset:0;z-index:2147483647">overlay</div>',
  '<span style="background-image:url(https://evil.example/track.png)">tracker</span>',
  '<span style="color:red;behavior:url(x.htc)">old ie</span>',
  '<span style="color:expression(alert(1))">expression</span>',
  '<details open ontoggle="alert(1)"><summary>x</summary></details>',
  '<video src="x" onerror="alert(1)"></video>',
  '<video poster="javascript:alert(1)"></video>',
  '<audio src="x"><source onerror="alert(1)"></audio>',
  "<template><img src=x onerror=alert(1)></template>",
  '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>',
  "<!--<img src=x onerror=alert(1)>-->",
  '<p id="__proto__" name="constructor">clobber</p>',
  '<img name="getElementById" id="cookie" src="x.png">',
  '<a href="https://example.com" target="_blank">no rel</a>',
  "$\\href{javascript:alert(1)}{click}$",
  "$\\url{javascript:alert(1)}$",
  "$\\htmlStyle{position:fixed;inset:0}{x}$",
  "$\\htmlData{onclick=alert(1)}{x}$",
  "$\\includegraphics{javascript:alert(1)}$",
  '```"><img src=x onerror=alert(1)>\ncode\n```',
  '```js onclick="alert(1)"\nconst x = 1;\n```',
  "```html\n<script>alert(1)</script>\n```",
];

/** One browser-like parser for every check: a Window per string runs out of memory. */
const browser = new Window();

/** Elements that must never reach the page. */
const FORBIDDEN_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "frame",
  "object",
  "embed",
  "applet",
  "form",
  "button",
  "textarea",
  "select",
  "base",
  "meta",
  "link",
  "template",
  "noscript",
  "animate",
  "set",
  "use",
  "foreignobject",
  "image",
]);
const URL_ATTRIBUTES = new Set([
  "href",
  "src",
  "poster",
  "action",
  "formaction",
  "xlink:href",
  "srcset",
  "data",
]);

/**
 * Parses `html` the way a browser does, then checks the resulting DOM: text
 * that merely looks like a tag (escaped, or inside an attribute) is harmless.
 * The check runs twice, the second time on the serialized DOM, so markup that
 * changes meaning when re-parsed (mutation XSS) is caught too.
 */
function expectInert(html: string, payload: string): void {
  let markup = html;
  for (let pass = 0; pass < 2; pass += 1) {
    const document = browser.document;
    document.body.innerHTML = markup;
    for (const element of document.body.querySelectorAll("*")) {
      const tag = element.tagName.toLowerCase();
      const where = `payload ${JSON.stringify(payload)} left <${tag}> in ${markup}`;
      expect(FORBIDDEN_TAGS.has(tag), where).toBe(false);
      if (tag === "input") {
        // GFM task lists: a disabled checkbox is the only input allowed.
        expect(element.getAttribute("type"), where).toBe("checkbox");
        expect(element.hasAttribute("disabled"), where).toBe(true);
      }
      for (const attr of Array.from(element.attributes)) {
        const { name } = attr;
        const value = attr.value ?? "";
        const attribute = name.toLowerCase();
        const detail = `${where} (attribute ${attribute}="${value}")`;
        expect(attribute.startsWith("on"), detail).toBe(false);
        if (URL_ATTRIBUTES.has(attribute)) {
          // Browsers ignore whitespace and control characters inside a scheme.
          const compact = [...value]
            .filter((char) => char.charCodeAt(0) > 0x20)
            .join("")
            .toLowerCase();
          expect(compact, detail).not.toMatch(/(?:^|,)(?:javascript|vbscript|data):/);
        }
        if (attribute === "style") {
          expect(value, detail).not.toMatch(
            /url\(|expression\(|behavior|position\s*:\s*(?:fixed|absolute|sticky)|z-index/i,
          );
        }
        if (attribute === "id" || attribute === "name") {
          // DOM clobbering: author ids are prefixed so they can't shadow globals.
          expect(value, detail).toMatch(/^user-content-/);
        }
      }
    }
    markup = document.body.innerHTML;
  }
}

/** A quiz where every rich-text field of every question type carries `payload`. */
function quizCarrying(payload: string): QuizDocument {
  const rich = (label: string): string => `${label}\n\n${payload}`;
  return QuizDocumentSchema.parse({
    schemaVersion: "1.0",
    id: "hostile",
    title: "Hostile",
    intro: rich("Intro"),
    questions: [
      {
        id: "sc",
        type: "single-choice",
        prompt: rich("Prompt"),
        hint: rich("Hint"),
        explanation: rich("Explanation"),
        options: [
          { id: "a", text: rich("A") },
          { id: "b", text: "B" },
        ],
        correctOptionId: "a",
      },
      {
        id: "ms",
        type: "multi-select",
        prompt: rich("Prompt"),
        options: [
          { id: "a", text: rich("A") },
          { id: "b", text: "B" },
        ],
        correctOptionIds: ["a"],
      },
      { id: "tf", type: "true-false", prompt: rich("Prompt"), correctAnswer: true },
      {
        id: "sa",
        type: "short-answer",
        prompt: rich("Prompt"),
        acceptedAnswers: ["x"],
      },
      {
        id: "la",
        type: "long-answer",
        prompt: rich("Prompt"),
        points: 2,
        sampleAnswer: rich("Sample"),
        rubric: [{ id: "r1", criterion: rich("Criterion"), points: 2 }],
      },
      {
        id: "or",
        type: "ordering",
        prompt: rich("Prompt"),
        items: [
          { id: "a", text: rich("A") },
          { id: "b", text: "B" },
        ],
        correctOrder: ["a", "b"],
      },
      {
        id: "ma",
        type: "matching",
        prompt: rich("Prompt"),
        pairs: [
          { id: "p1", left: rich("L"), right: rich("R") },
          { id: "p2", left: "L2", right: "R2" },
        ],
        distractors: [rich("D")],
      },
      {
        id: "to",
        type: "terminal-output",
        prompt: rich("Prompt"),
        command: "echo hi",
        options: [
          { id: "a", text: rich("A") },
          { id: "b", text: "B" },
        ],
        correctOptionId: "a",
      },
      {
        id: "cl",
        type: "cloze",
        prompt: `${payload}\n\nThe answer is {{blank}}.`,
        blanks: [{ id: "blank", acceptedAnswers: ["x"] }],
      },
    ],
  });
}

/** Every string in the compiled quiz: rich-text fields are HTML, the rest is inert data. */
function compiledHtml(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(compiledHtml);
  }
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap(compiledHtml);
  }
  return [];
}

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "wqf-adversarial-"));
});
afterAll(async () => {
  rmSync(dir, { recursive: true, force: true });
  await browser.happyDOM.close();
});

describe("the inertness check", () => {
  it.each([
    "<script>alert(1)</script>",
    "<img src=x onerror=alert(1)>",
    '<a href="java&#x09;script:alert(1)">x</a>',
    '<span style="position:fixed">x</span>',
    '<p id="cookie">x</p>',
    "<input type=text>",
  ])("fails on unsanitized %s", (html) => {
    expect(() => expectInert(html, html)).toThrow();
  });

  it("passes escaped text and attribute values that only look like tags", () => {
    expectInert('<p title="<script>">&#x3C;img onerror=alert(1)></p>', "escaped");
  });
});

describe("hostile content in every rich-text field", () => {
  it.each(PAYLOADS)("neutralizes %s", async (payload) => {
    const result = await compileQuiz(quizCarrying(payload), { sourceDir: dir });
    for (const html of compiledHtml(result.quiz)) {
      expectInert(html, payload);
    }
  });

  it("neutralizes every payload at once in compileRichText", async () => {
    const all = PAYLOADS.join("\n\n");
    expectInert(await compileRichText(all), all);
  });

  it("still renders the harmless parts of a payload", async () => {
    const html = await compileRichText('<a href="JaVaScRiPt:alert(1)">mixed case</a> **bold**');
    expect(html).toContain("mixed case");
    expect(html).toContain("<strong>bold</strong>");
  });

  it("keeps script inside code blocks as escaped text", async () => {
    const html = await compileRichText("```html\n<script>alert(1)</script>\n```");
    expect(html).toContain("&#x3C;");
    expect(html).not.toMatch(/<script/i);
  });
});

describe("hostile content that targets the build itself", () => {
  it("does not expand recursive KaTeX macros forever", async () => {
    const started = Date.now();
    const html = await compileRichText("$\\def\\a{\\a\\a}\\a$ and $\\gdef\\b{\\b}\\b$");
    expect(Date.now() - started).toBeLessThan(5000);
    expect(html).not.toMatch(/<script/i);
  });

  it("compiles deeply nested Markdown in reasonable time", async () => {
    const started = Date.now();
    const nested = `${"> ".repeat(500)}deep\n\n${"- ".repeat(200)}list\n\n${"*".repeat(2000)}`;
    await compileRichText(nested);
    expect(Date.now() - started).toBeLessThan(10_000);
  });

  it("compiles deeply nested HTML in reasonable time", async () => {
    const started = Date.now();
    const html = await compileRichText(`${"<div>".repeat(2000)}x${"</div>".repeat(2000)}`);
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(html).toContain("x");
  });

  it("refuses YAML alias bombs in Markdown front matter", () => {
    const bomb = [
      "---",
      "schemaVersion: '1.0'",
      "id: bomb",
      "a: &a [x, x, x, x, x, x, x, x, x, x]",
      "b: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a, *a]",
      "c: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b, *b]",
      "d: &d [*c, *c, *c, *c, *c, *c, *c, *c, *c, *c]",
      "e: &e [*d, *d, *d, *d, *d, *d, *d, *d, *d, *d]",
      "f: &f [*e, *e, *e, *e, *e, *e, *e, *e, *e, *e]",
      "title: [*f, *f, *f, *f, *f, *f, *f, *f, *f, *f]",
      "---",
      "",
    ].join("\n");
    const started = Date.now();
    const result = parseQuizMarkdown(bomb);
    expect(Date.now() - started).toBeLessThan(5000);
    expect(result.ok).toBe(false);
  });

  it("does not resolve prototype keys from JSON or front matter", () => {
    const fixture = JSON.parse(
      readFileSync(new URL("../fixtures/valid-all-types.json", import.meta.url), "utf8"),
    ) as Record<string, unknown>;
    const hostile = JSON.parse(
      JSON.stringify(fixture).replace("{", '{"__proto__":{"polluted":true},'),
    ) as unknown;
    QuizDocumentSchema.safeParse(hostile);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });
});
