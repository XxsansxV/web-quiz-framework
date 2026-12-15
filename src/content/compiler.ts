import rehypeShiki from "@shikijs/rehype";
import type { RehypeShikiOptions } from "@shikijs/rehype";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { bundledLanguages, bundledLanguagesAlias } from "shiki";
import { unified } from "unified";
import type { Nodes as MdastNodes, Root as MdastRoot } from "mdast";
import type { VFile } from "vfile";
import {
  resolveQuizSlug,
  type CompiledBaseQuestion,
  type CompiledOption,
  type CompiledPair,
  type CompiledQuestion,
  type CompiledQuiz,
  type CompiledRubricCriterion,
  type Question,
  type QuizDocument,
} from "../schema";
import {
  rehypeMediaAssets,
  type ExternalReference,
  type MediaAsset,
  type MediaAssetIssue,
} from "./assets";
import { rehypeMathLabels } from "./math";
import { wqfSanitizeSchema } from "./sanitize";
import { rehypeTableScroll } from "./tables";

export interface CompileQuizOptions {
  /** Directory of the quiz source file; relative media resolves against it. */
  sourceDir: string;
  /** Media must stay inside this directory (defaults to `sourceDir`). */
  assetRoot?: string;
  /** Defaults to the quiz's id/slug. */
  quizSlug?: string;
  /** URL prefix for media, relative to the quiz page (default `../../assets/media/<slug>/`). */
  mediaUrlBase?: string;
}

export interface CompileQuizResult {
  quiz: CompiledQuiz;
  assets: MediaAsset[];
  issues: MediaAssetIssue[];
  /** Media URLs on other sites (images, audio, video, posters, caption tracks). */
  external: ExternalReference[];
}

interface RichTextCompiler {
  html(markdown: string): Promise<string>;
  /** Like `html`, with `{{id}}` markers turned into blank placeholders. */
  clozeHtml(markdown: string): Promise<string>;
  optionalHtml(markdown: string | undefined): Promise<string | undefined>;
}

const CLOZE_MARKER = /\{\{([^{}]+)\}\}/g;

/** Matches the placeholders `remarkClozeBlanks` emits, in document order. */
export const CLOZE_PLACEHOLDER = /data-wqf-blank="([^"]*)"/g;

/**
 * Remark plugin: in files flagged with `data.wqfCloze`, turns `{{id}}` markers
 * in text into blank placeholders. Code, inline code, and math are separate
 * node types, so markers inside them stay literal.
 */
function remarkClozeBlanks() {
  const transform = (node: MdastNodes): void => {
    if (!("children" in node)) {
      return;
    }
    const children: MdastNodes[] = [];
    for (const child of node.children as MdastNodes[]) {
      if (child.type !== "text" || !child.value.includes("{{")) {
        transform(child);
        children.push(child);
        continue;
      }
      let last = 0;
      for (const match of child.value.matchAll(CLOZE_MARKER)) {
        const index = match.index;
        if (index > last) {
          children.push({ type: "text", value: child.value.slice(last, index) });
        }
        children.push({
          type: "text",
          value: "____",
          data: {
            hName: "span",
            hProperties: { className: ["wqf-cloze__blank"], dataWqfBlank: match[1] ?? "" },
          },
        });
        last = index + match[0].length;
      }
      if (last < child.value.length) {
        children.push({ type: "text", value: child.value.slice(last) });
      }
    }
    (node as { children: MdastNodes[] }).children = children;
  };
  return (tree: MdastRoot, file: VFile): void => {
    if (file.data["wqfCloze"] === true) {
      transform(tree);
    }
  };
}

/** Fenced code block opening with an info string. */
const CODE_FENCE = /^[ \t]*(?:`{3,}|~{3,})[ \t]*([A-Za-z0-9_+.-]+)/gm;

/** Every Markdown string the compiler will turn into HTML. */
function collectRichMarkdown(quiz: QuizDocument): string[] {
  const fields: string[] = [];
  if (quiz.intro !== undefined) {
    fields.push(quiz.intro);
  }
  for (const question of quiz.questions) {
    fields.push(question.prompt);
    if (question.hint !== undefined) {
      fields.push(question.hint);
    }
    if (question.explanation !== undefined) {
      fields.push(question.explanation);
    }
    switch (question.type) {
      case "single-choice":
      case "multi-select":
      case "terminal-output":
        fields.push(...question.options.map((option) => option.text));
        break;
      case "long-answer":
        if (question.sampleAnswer !== undefined) {
          fields.push(question.sampleAnswer);
        }
        for (const criterion of question.rubric ?? []) {
          fields.push(criterion.criterion);
        }
        break;
      case "ordering":
        fields.push(...question.items.map((item) => item.text));
        break;
      case "matching":
        for (const pair of question.pairs) {
          fields.push(pair.left, pair.right);
        }
        fields.push(...question.distractors);
        break;
      case "true-false":
      case "short-answer":
        break;
    }
  }
  return fields;
}

/** True for language names and aliases Shiki ships grammars for. */
function isKnownLanguage(language: string): boolean {
  return language in bundledLanguages || language in bundledLanguagesAlias;
}

/** Languages used by fenced code blocks, so Shiki loads only what is needed. */
function collectCodeLanguages(quiz: QuizDocument): string[] {
  const languages = new Set<string>();
  for (const markdown of collectRichMarkdown(quiz)) {
    for (const match of markdown.matchAll(CODE_FENCE)) {
      if (match[1] !== undefined) {
        languages.add(match[1].toLowerCase());
      }
    }
  }
  return [...languages];
}

async function compileOptions(
  options: readonly { id: string; text: string }[],
  compiler: RichTextCompiler,
): Promise<CompiledOption[]> {
  const compiled: CompiledOption[] = [];
  for (const option of options) {
    compiled.push({ id: option.id, text: await compiler.html(option.text) });
  }
  return compiled;
}

async function compileQuestion(
  question: Question,
  compiler: RichTextCompiler,
  issues: MediaAssetIssue[],
): Promise<CompiledQuestion> {
  const base: CompiledBaseQuestion = {
    id: question.id,
    type: question.type,
    title: question.title,
    prompt:
      question.type === "cloze"
        ? await compiler.clozeHtml(question.prompt)
        : await compiler.html(question.prompt),
    points: question.points,
    hint: await compiler.optionalHtml(question.hint),
    explanation: await compiler.optionalHtml(question.explanation),
    tags: question.tags,
    pool: question.pool,
  };

  switch (question.type) {
    case "single-choice":
      return {
        ...base,
        type: "single-choice",
        options: await compileOptions(question.options, compiler),
        correctOptionId: question.correctOptionId,
      };
    case "multi-select":
      return {
        ...base,
        type: "multi-select",
        options: await compileOptions(question.options, compiler),
        correctOptionIds: question.correctOptionIds,
        scoring: question.scoring,
      };
    case "true-false":
      return {
        ...base,
        type: "true-false",
        correctAnswer: question.correctAnswer,
        labels: question.labels,
      };
    case "short-answer":
      return {
        ...base,
        type: "short-answer",
        acceptedAnswers: question.acceptedAnswers,
        regexPattern: question.regexPattern,
        caseSensitive: question.caseSensitive,
        trimWhitespace: question.trimWhitespace,
        normalizeWhitespace: question.normalizeWhitespace,
        placeholder: question.placeholder,
      };
    case "long-answer": {
      const rubric: CompiledRubricCriterion[] = [];
      for (const criterion of question.rubric ?? []) {
        rubric.push({
          id: criterion.id,
          criterion: await compiler.html(criterion.criterion),
          points: criterion.points,
        });
      }
      return {
        ...base,
        type: "long-answer",
        gradingMode: question.gradingMode,
        sampleAnswer: await compiler.optionalHtml(question.sampleAnswer),
        rubric: question.rubric === undefined ? undefined : rubric,
        keywords: question.keywords,
        minWords: question.minWords,
        maxWords: question.maxWords,
        placeholder: question.placeholder,
      };
    }
    case "ordering":
      return {
        ...base,
        type: "ordering",
        items: await compileOptions(question.items, compiler),
        correctOrder: question.correctOrder,
        scoring: question.scoring,
      };
    case "matching": {
      const pairs: CompiledPair[] = [];
      for (const pair of question.pairs) {
        pairs.push({
          id: pair.id,
          left: await compiler.html(pair.left),
          right: await compiler.html(pair.right),
        });
      }
      const distractors: string[] = [];
      for (const distractor of question.distractors) {
        distractors.push(await compiler.html(distractor));
      }
      return {
        ...base,
        type: "matching",
        pairs,
        distractors,
        scoring: question.scoring,
      };
    }
    case "terminal-output":
      return {
        ...base,
        type: "terminal-output",
        shell: question.shell,
        command: question.command,
        options: await compileOptions(question.options, compiler),
        correctOptionId: question.correctOptionId,
      };
    case "cloze": {
      const rendered = new Set([...base.prompt.matchAll(CLOZE_PLACEHOLDER)].map((m) => m[1]));
      for (const blank of question.blanks) {
        if (!rendered.has(blank.id)) {
          issues.push({
            code: "E_CLOZE_BLANK_NOT_RENDERED",
            message: `Blank "${blank.id}" in question "${question.id}" only appears inside code or math, so no input would be shown`,
            path: `questions.${question.id}.blanks`,
          });
        }
      }
      return {
        ...base,
        type: "cloze",
        blanks: question.blanks.map((blank) => ({
          id: blank.id,
          acceptedAnswers: blank.acceptedAnswers,
          caseSensitive: blank.caseSensitive,
          placeholder: blank.placeholder,
        })),
        scoring: question.scoring,
      };
    }
  }
}

/** Languages loaded for general Markdown rendering (docs, handouts). */
const GENERAL_CODE_LANGUAGES = [
  "bash",
  "css",
  "diff",
  "html",
  "js",
  "json",
  "jsx",
  "markdown",
  "python",
  "sh",
  "sql",
  "text",
  "ts",
  "tsx",
  "xml",
  "yaml",
] as const;

/**
 * Compiles arbitrary Markdown into sanitized HTML with the same
 * GFM + KaTeX + Shiki + sanitize pipeline used for quiz content.
 */
export async function compileRichText(markdown: string): Promise<string> {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeKatex)
    .use(rehypeMathLabels)
    .use(rehypeShiki, {
      themes: { light: "github-light", dark: "github-dark" },
      defaultColor: false,
      langs: [...GENERAL_CODE_LANGUAGES] as NonNullable<RehypeShikiOptions["langs"]>,
    })
    .use(rehypeTableScroll)
    .use(rehypeSanitize, wqfSanitizeSchema)
    .use(rehypeStringify);
  return String(await processor.process(markdown)).trim();
}

/**
 * Compiles every rich-text field of a quiz into sanitized HTML at build time
 * (Markdown + GFM + KaTeX + Shiki), resolves local media assets, and returns the
 * client-ready `CompiledQuiz` IR (docs/ARCHITECTURE.md §2).
 */
export async function compileQuiz(
  quiz: QuizDocument,
  options: CompileQuizOptions,
): Promise<CompileQuizResult> {
  const quizSlug = options.quizSlug ?? resolveQuizSlug(quiz);
  const assets: MediaAsset[] = [];
  const issues: MediaAssetIssue[] = [];
  const external: ExternalReference[] = [];
  const warnedLanguages = new Set<string>();
  const languages = collectCodeLanguages(quiz).filter(isKnownLanguage);
  const shikiLangs = [...languages, "text"] as NonNullable<RehypeShikiOptions["langs"]>;
  const mediaOptions = {
    quizSlug,
    sourceDir: options.sourceDir,
    assetRoot: options.assetRoot ?? options.sourceDir,
    mediaUrlBase: options.mediaUrlBase ?? `../../assets/media/${quizSlug}/`,
    assets,
    issues,
    external,
  };

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkClozeBlanks)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeKatex)
    .use(rehypeMathLabels)
    .use(rehypeShiki, {
      themes: { light: "github-light", dark: "github-dark" },
      defaultColor: false,
      langs: shikiLangs,
      fallbackLanguage: "text",
      onFallback: ({ requestedLanguage }) => {
        if (!warnedLanguages.has(requestedLanguage)) {
          warnedLanguages.add(requestedLanguage);
          issues.push({
            severity: "warning",
            code: "W_UNKNOWN_CODE_LANGUAGE",
            message: `Unknown code block language "${requestedLanguage}"; it is shown without highlighting`,
            path: `code:${requestedLanguage}`,
          });
        }
      },
    })
    .use(rehypeMediaAssets, mediaOptions)
    .use(rehypeTableScroll)
    .use(rehypeSanitize, wqfSanitizeSchema)
    .use(rehypeStringify);

  const compiler: RichTextCompiler = {
    html: async (markdown) => String(await processor.process(markdown)).trim(),
    clozeHtml: async (markdown) =>
      String(await processor.process({ value: markdown, data: { wqfCloze: true } })).trim(),
    optionalHtml: async (markdown) =>
      markdown === undefined ? undefined : String(await processor.process(markdown)).trim(),
  };

  const questions: CompiledQuestion[] = [];
  for (const question of quiz.questions) {
    questions.push(await compileQuestion(question, compiler, issues));
  }

  let cover: CompiledQuiz["cover"];
  if (quiz.cover !== undefined) {
    const tree = await unified()
      .use(rehypeMediaAssets, { ...mediaOptions, mediaUrlBase: `assets/media/${quizSlug}/` })
      .use(rehypeSanitize, wqfSanitizeSchema)
      .run({
        type: "root",
        children: [
          { type: "element", tagName: "img", properties: { ...quiz.cover }, children: [] },
        ],
      });
    const image = tree.children[0];
    const src = image?.type === "element" ? image.properties["src"] : undefined;
    if (typeof src === "string" && src !== "") {
      cover = { src, alt: quiz.cover.alt };
    } else {
      issues.push({ code: "E_MEDIA_URL", message: "Invalid catalog image URL", path: "cover.src" });
    }
  }

  return {
    quiz: {
      schemaVersion: quiz.schemaVersion,
      id: quiz.id,
      slug: quizSlug,
      title: quiz.title,
      description: quiz.description,
      lang: quiz.lang,
      cover,
      intro: await compiler.optionalHtml(quiz.intro),
      category: quiz.category,
      difficulty: quiz.difficulty,
      tags: quiz.tags,
      author: quiz.author,
      estimatedMinutes: quiz.estimatedMinutes,
      settings: quiz.settings,
      questions,
    },
    assets,
    issues,
    external,
  };
}
