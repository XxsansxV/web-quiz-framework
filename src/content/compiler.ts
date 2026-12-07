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
import { unified } from "unified";
import {
  resolveQuizSlug,
  type Difficulty,
  type Keyword,
  type Question,
  type QuestionType,
  type QuizDocument,
  type QuizSettings,
} from "../schema";
import { rehypeMediaAssets, type MediaAsset, type MediaAssetIssue } from "./assets";
import { wqfSanitizeSchema } from "./sanitize";

export interface CompiledOption {
  id: string;
  /** Sanitized HTML compiled from Markdown. */
  text: string;
}

export interface CompiledPair {
  id: string;
  left: string;
  right: string;
}

export interface CompiledRubricCriterion {
  id: string;
  criterion: string;
  points: number;
}

export type CompiledKeyword = Keyword;

interface CompiledBaseQuestion {
  id: string;
  type: QuestionType;
  title?: string;
  /** Sanitized HTML compiled from Markdown. */
  prompt: string;
  points: number;
  hint?: string;
  explanation?: string;
  tags: string[];
}

export interface CompiledSingleChoiceQuestion extends CompiledBaseQuestion {
  type: "single-choice";
  options: CompiledOption[];
  correctOptionId: string;
}

export interface CompiledMultiSelectQuestion extends CompiledBaseQuestion {
  type: "multi-select";
  options: CompiledOption[];
  correctOptionIds: string[];
  scoring: "exact" | "partial";
}

export interface CompiledTrueFalseQuestion extends CompiledBaseQuestion {
  type: "true-false";
  correctAnswer: boolean;
  labels: { true: string; false: string };
}

export interface CompiledShortAnswerQuestion extends CompiledBaseQuestion {
  type: "short-answer";
  acceptedAnswers: string[];
  regexPattern?: string;
  caseSensitive: boolean;
  trimWhitespace: boolean;
  normalizeWhitespace: boolean;
  placeholder?: string;
}

export interface CompiledLongAnswerQuestion extends CompiledBaseQuestion {
  type: "long-answer";
  gradingMode: "self-assessment" | "keyword";
  sampleAnswer?: string;
  rubric?: CompiledRubricCriterion[];
  keywords?: CompiledKeyword[];
  minWords?: number;
  maxWords?: number;
  placeholder?: string;
}

export interface CompiledOrderingQuestion extends CompiledBaseQuestion {
  type: "ordering";
  items: CompiledOption[];
  correctOrder?: string[];
  scoring: "exact" | "partial";
}

export interface CompiledMatchingQuestion extends CompiledBaseQuestion {
  type: "matching";
  pairs: CompiledPair[];
  distractors: string[];
  scoring: "exact" | "partial";
}

export type CompiledQuestion =
  | CompiledSingleChoiceQuestion
  | CompiledMultiSelectQuestion
  | CompiledTrueFalseQuestion
  | CompiledShortAnswerQuestion
  | CompiledLongAnswerQuestion
  | CompiledOrderingQuestion
  | CompiledMatchingQuestion;

/** Client payload: the quiz with every rich-text field compiled to safe HTML. */
export interface CompiledQuiz {
  schemaVersion: "1.0";
  id: string;
  slug: string;
  title: string;
  description: string;
  intro?: string;
  category?: string;
  difficulty?: Difficulty;
  tags: string[];
  author?: string;
  estimatedMinutes?: number;
  settings: QuizSettings;
  questions: CompiledQuestion[];
}

export interface CompileQuizOptions {
  /** Directory of the quiz source file; relative media resolves against it. */
  sourceDir: string;
  /** Defaults to the quiz's id/slug. */
  quizSlug?: string;
  /** URL prefix for media, relative to the quiz page (default `../../assets/media/<slug>/`). */
  mediaUrlBase?: string;
}

export interface CompileQuizResult {
  quiz: CompiledQuiz;
  assets: MediaAsset[];
  issues: MediaAssetIssue[];
}

interface RichTextCompiler {
  html(markdown: string): Promise<string>;
  optionalHtml(markdown: string | undefined): Promise<string | undefined>;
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
): Promise<CompiledQuestion> {
  const base: CompiledBaseQuestion = {
    id: question.id,
    type: question.type,
    title: question.title,
    prompt: await compiler.html(question.prompt),
    points: question.points,
    hint: await compiler.optionalHtml(question.hint),
    explanation: await compiler.optionalHtml(question.explanation),
    tags: question.tags,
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
  }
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
  const languages = collectCodeLanguages(quiz);
  const shikiLangs = [...languages, "text"] as NonNullable<RehypeShikiOptions["langs"]>;

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeKatex)
    .use(rehypeShiki, {
      themes: { light: "github-light", dark: "github-dark" },
      defaultColor: false,
      langs: shikiLangs,
    })
    .use(rehypeMediaAssets, {
      quizSlug,
      sourceDir: options.sourceDir,
      mediaUrlBase: options.mediaUrlBase ?? `../../assets/media/${quizSlug}/`,
      assets,
      issues,
    })
    .use(rehypeSanitize, wqfSanitizeSchema)
    .use(rehypeStringify);

  const compiler: RichTextCompiler = {
    html: async (markdown) => String(await processor.process(markdown)).trim(),
    optionalHtml: async (markdown) =>
      markdown === undefined ? undefined : String(await processor.process(markdown)).trim(),
  };

  const questions: CompiledQuestion[] = [];
  for (const question of quiz.questions) {
    questions.push(await compileQuestion(question, compiler));
  }

  return {
    quiz: {
      schemaVersion: quiz.schemaVersion,
      id: quiz.id,
      slug: quizSlug,
      title: quiz.title,
      description: quiz.description,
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
  };
}
