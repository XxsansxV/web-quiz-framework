import type { Heading, List, ListItem, Paragraph, PhrasingContent, Root, RootContent } from "mdast";
import remarkDirective from "remark-directive";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import { unified } from "unified";
import { parse as parseYaml } from "yaml";
import {
  QUESTION_TYPES,
  QuizDocumentSchema,
  type QuizDocument,
  type QuestionType,
} from "../schema";
import type { Diagnostic } from "./diagnostics";
import { lintQuiz } from "./lint";
import { issueToDiagnostic } from "./schema-diagnostics";

export interface ParseMarkdownOptions {
  /** Display path recorded on diagnostics (defaults to none). */
  file?: string;
}

export type MarkdownQuizParseResult =
  | { ok: true; quiz: QuizDocument; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] };

interface SourcePosition {
  line?: number;
  column?: number;
}

type ContainerDirectiveNode = Extract<RootContent, { type: "containerDirective" }>;

const parseProcessor = unified()
  .use(remarkParse)
  .use(remarkFrontmatter)
  .use(remarkGfm)
  .use(remarkDirective);

const stringifyProcessor = unified().use(remarkStringify).use(remarkGfm).use(remarkDirective);

/** Directives that may appear directly inside a question block. */
const QUESTION_DIRECTIVES = new Set([
  "options",
  "answers",
  "blanks",
  "sample-answer",
  "rubric",
  "keywords",
  "order",
  "pairs",
  "distractors",
  "hint",
  "explanation",
]);

const ATTRIBUTE_BLOCK = /\{([^}]*)\}\s*$/;
const ID_TOKEN = /(?:^|\s)#([A-Za-z0-9_-]+)/;
const ATTRIBUTE_ENTRY = /([A-Za-z][\w-]*)=("[^"]*"|'[^']*'|[^\s]+)/g;
const ID_PREFIX = /^\{#([A-Za-z0-9_-]+)\}\s*/;
/** Trailing `(weight=2 caseSensitive=true)` settings on a keyword. */
const KEYWORD_SETTINGS_GROUP =
  /\s*\(((?:\s*(?:weight|caseSensitive)=(?:"[^"]*"|'[^']*'|[^\s)"']+))+)\s*\)\s*$/;
/**
 * Trailing `(caseSensitive=true placeholder="...")` settings on a cloze blank.
 * Only groups made entirely of known keys match, so answers such as `f(x)`
 * are left alone.
 */
const BLANK_SETTINGS_GROUP =
  /\s*\(((?:\s*(?:caseSensitive|placeholder)=(?:"[^"]*"|'[^']*'|[^\s)"']+))+)\s*\)\s*$/;

function positionOf(node: {
  position?: { start?: { line: number; column: number } };
}): SourcePosition {
  const start = node.position?.start;
  return start === undefined ? {} : { line: start.line, column: start.column };
}

function stringifyNodes(nodes: readonly RootContent[]): string {
  if (nodes.length === 0) {
    return "";
  }
  return stringifyProcessor.stringify({ type: "root", children: [...nodes] }).trim();
}

function stringifyInline(nodes: readonly PhrasingContent[]): string {
  if (nodes.length === 0) {
    return "";
  }
  const paragraph: Paragraph = { type: "paragraph", children: [...nodes] };
  const root: Root = { type: "root", children: [paragraph] };
  return stringifyProcessor.stringify(root).trim();
}

function unquote(value: string): string {
  const quoted =
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"));
  return quoted ? value.slice(1, -1) : value;
}

interface HeadingInfo {
  title?: string;
  id?: string;
  attributes: Record<string, string>;
}

/** Splits `## Title {#id type=... points=2}` into title, id, and attributes. */
function parseHeadingText(text: string): HeadingInfo {
  const block = ATTRIBUTE_BLOCK.exec(text);
  if (block?.[1] === undefined) {
    return { title: text.trim() || undefined, attributes: {} };
  }
  const title = text.slice(0, block.index).trim();
  const inner = block[1];
  const attributes: Record<string, string> = {};
  for (const match of inner.matchAll(ATTRIBUTE_ENTRY)) {
    const key = match[1];
    const value = match[2];
    if (key !== undefined && value !== undefined) {
      attributes[key] = unquote(value);
    }
  }
  return {
    title: title === "" ? undefined : title,
    id: ID_TOKEN.exec(inner)?.[1],
    attributes,
  };
}

function parseFrontmatter(
  value: string,
  position: SourcePosition,
  diagnostics: Diagnostic[],
): Record<string, unknown> {
  try {
    const parsed: unknown = parseYaml(value);
    if (parsed === null || parsed === undefined) {
      return {};
    }
    if (typeof parsed !== "object" || Array.isArray(parsed)) {
      diagnostics.push({
        severity: "error",
        code: "E_INVALID_FRONTMATTER",
        message: "Frontmatter must be a YAML mapping of QuizDocument fields",
        ...position,
      });
      return {};
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    const linePosition = (error as { linePos?: [{ line: number; col: number }, unknown] }).linePos;
    diagnostics.push({
      severity: "error",
      code: "E_INVALID_FRONTMATTER",
      message: `Invalid YAML frontmatter: ${error instanceof Error ? error.message : String(error)}`,
      line:
        linePosition?.[0].line !== undefined
          ? (position.line ?? 1) + linePosition[0].line
          : position.line,
      column: linePosition?.[0].col ?? position.column,
    });
    return {};
  }
}

function parseNumberAttribute(
  value: string,
  key: string,
  position: SourcePosition,
  diagnostics: Diagnostic[],
): number | undefined {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    diagnostics.push({
      severity: "error",
      code: "E_INVALID_ATTRIBUTE",
      message: `Attribute "${key}" must be a number (found "${value}")`,
      ...position,
    });
    return undefined;
  }
  return parsed;
}

function parseBooleanAttribute(
  value: string,
  key: string,
  position: SourcePosition,
  diagnostics: Diagnostic[],
): boolean | undefined {
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  diagnostics.push({
    severity: "error",
    code: "E_INVALID_ATTRIBUTE",
    message: `Attribute "${key}" must be true or false (found "${value}")`,
    ...position,
  });
  return undefined;
}

function applyHeadingAttributes(
  question: Record<string, unknown>,
  attributes: Record<string, string>,
  position: SourcePosition,
  diagnostics: Diagnostic[],
): void {
  for (const [key, value] of Object.entries(attributes)) {
    switch (key) {
      case "type":
        // Handled separately (needs to drive question construction).
        break;
      case "points":
        question.points = parseNumberAttribute(value, key, position, diagnostics);
        break;
      case "minWords":
      case "maxWords": {
        const parsed = parseNumberAttribute(value, key, position, diagnostics);
        if (parsed !== undefined) {
          question[key] = parsed;
        }
        break;
      }
      case "scoring":
        question.scoring = value;
        break;
      case "grading":
        question.gradingMode = value;
        break;
      case "caseSensitive":
        question.caseSensitive = parseBooleanAttribute(value, key, position, diagnostics);
        break;
      case "trim":
        question.trimWhitespace = parseBooleanAttribute(value, key, position, diagnostics);
        break;
      case "normalizeWhitespace":
        question.normalizeWhitespace = parseBooleanAttribute(value, key, position, diagnostics);
        break;
      case "tags":
        question.tags = value
          .split(",")
          .map((tag) => tag.trim())
          .filter((tag) => tag !== "");
        break;
      case "pool":
        question.pool = value;
        break;
      case "answer":
        question.correctAnswer = parseBooleanAttribute(value, key, position, diagnostics);
        break;
      case "command":
        question.command = value;
        break;
      case "shell":
        question.shell = value;
        break;
      case "placeholder":
        question.placeholder = value;
        break;
      default:
        diagnostics.push({
          severity: "error",
          code: "E_UNKNOWN_ATTRIBUTE",
          message: `Unknown heading attribute "${key}"`,
          ...position,
        });
    }
  }
}

function findList(node: ContainerDirectiveNode): List | undefined {
  return node.children.find((child): child is List => child.type === "list");
}

function directiveMarkdown(node: ContainerDirectiveNode): string {
  return stringifyNodes(node.children);
}

/** Verbatim directive body from the source (Markdown escaping must not rewrite e.g. regexes). */
function rawDirectiveContent(node: ContainerDirectiveNode, source: string): string {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (start === undefined || end === undefined) {
    return directiveMarkdown(node);
  }
  const lines = source.slice(start, end).split("\n");
  return lines.slice(1, -1).join("\n").trim();
}

/**
 * A list item's text exactly as written (after the list marker), with
 * continuation-line indentation removed. Answer lists use this instead of
 * re-serialized Markdown so escapes such as `\,` survive and values are not
 * rewritten (`[x]` would otherwise come back as `\[x]`).
 */
function rawItemText(item: ListItem, source: string): string {
  const first = item.children[0];
  const start = first?.position?.start.offset;
  const end = item.position?.end.offset;
  if (first === undefined || start === undefined || end === undefined) {
    return stringifyNodes(item.children);
  }
  const indent = " ".repeat(Math.max((first.position?.start.column ?? 1) - 1, 0));
  return source
    .slice(start, end)
    .split("\n")
    .map((line, index) => (index > 0 && line.startsWith(indent) ? line.slice(indent.length) : line))
    .join("\n")
    .trim();
}

/** Splits on `separator` except where it is escaped with a backslash. */
function splitUnescaped(text: string, separator: string): string[] {
  const parts: string[] = [];
  let current = "";
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "\\" && text.startsWith(separator, index + 1)) {
      current += separator;
      index += separator.length;
    } else if (text.startsWith(separator, index)) {
      parts.push(current);
      current = "";
      index += separator.length - 1;
    } else {
      current += text[index];
    }
  }
  parts.push(current);
  return parts;
}

function stripIdPrefix(text: string, fallbackId: string): { id: string; text: string } {
  const match = ID_PREFIX.exec(text);
  if (match?.[1] !== undefined) {
    return { id: match[1], text: text.slice(match[0].length).trim() };
  }
  return { id: fallbackId, text };
}

interface ParsedOptions {
  options: { id: string; text: string }[];
  checkedIds: string[];
}

function parseOptionsDirective(
  node: ContainerDirectiveNode,
  diagnostics: Diagnostic[],
): ParsedOptions {
  const list = findList(node);
  if (list === undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_MISSING_LIST",
      message: ":::options must contain a task list (- [x] / - [ ])",
      ...positionOf(node),
    });
    return { options: [], checkedIds: [] };
  }
  const options: { id: string; text: string }[] = [];
  const checkedIds: string[] = [];
  list.children.forEach((item, index) => {
    const { id, text } = stripIdPrefix(stringifyNodes(item.children), `opt-${index + 1}`);
    if (text === "") {
      diagnostics.push({
        severity: "error",
        code: "E_EMPTY_OPTION",
        message: `Option ${index + 1} is empty`,
        ...positionOf(item),
      });
      return;
    }
    options.push({ id, text });
    if ((item as ListItem & { checked?: boolean | null }).checked === true) {
      checkedIds.push(id);
    }
  });
  return { options, checkedIds };
}

function parseAnswersDirective(
  node: ContainerDirectiveNode,
  source: string,
  diagnostics: Diagnostic[],
): { acceptedAnswers: string[]; regexPattern?: string; regexFlags?: string } {
  const acceptedAnswers: string[] = [];
  let regexPattern: string | undefined;
  let regexFlags: string | undefined;
  for (const child of node.children) {
    if (child.type === "list") {
      for (const item of child.children) {
        const text = rawItemText(item, source);
        if (text === "") {
          continue;
        }
        // `\/literal/` is an answer that happens to look like a regex.
        if (text.startsWith("\\/")) {
          acceptedAnswers.push(splitUnescaped(text.slice(1), ",").join(","));
          continue;
        }
        const regexMatch = /^\/([\s\S]+)\/([a-z]*)$/.exec(text);
        if (regexMatch?.[1] !== undefined) {
          regexPattern = regexMatch[1];
          regexFlags = regexMatch[2] ?? "";
        } else {
          acceptedAnswers.push(splitUnescaped(text, ",").join(","));
        }
      }
    } else if (child.type === "containerDirective" && child.name === "regex") {
      regexPattern = rawDirectiveContent(child, source);
    } else if (child.type !== "paragraph" || stringifyNodes([child]) !== "") {
      diagnostics.push({
        severity: "error",
        code: "E_INVALID_ANSWERS_CONTENT",
        message: ":::answers only accepts a bullet list of answers or a nested :::regex block",
        ...positionOf(child),
      });
    }
  }
  if (regexPattern === undefined) {
    return { acceptedAnswers };
  }
  return regexFlags === undefined || regexFlags === ""
    ? { acceptedAnswers, regexPattern }
    : { acceptedAnswers, regexPattern, regexFlags };
}

interface ClozeBlankInput {
  id: string;
  acceptedAnswers: string[];
  caseSensitive: boolean;
  placeholder?: string;
}

function parseBlanksDirective(
  node: ContainerDirectiveNode,
  source: string,
  diagnostics: Diagnostic[],
): ClozeBlankInput[] {
  const list = findList(node);
  if (list === undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_MISSING_LIST",
      message: ":::blanks must contain a list (- {#id} answer, alternative)",
      ...positionOf(node),
    });
    return [];
  }
  const blanks: ClozeBlankInput[] = [];
  list.children.forEach((item, index) => {
    const stripped = stripIdPrefix(rawItemText(item, source), `blank-${index + 1}`);
    const { id } = stripped;
    let text = stripped.text;
    const settings: Record<string, string> = {};
    const group = BLANK_SETTINGS_GROUP.exec(text);
    if (group?.[1] !== undefined) {
      for (const match of group[1].matchAll(ATTRIBUTE_ENTRY)) {
        if (match[1] !== undefined && match[2] !== undefined) {
          settings[match[1]] = unquote(match[2]);
        }
      }
      text = text.slice(0, group.index).trim();
    }
    // Answers are comma-separated; `\,` is a literal comma.
    const acceptedAnswers = splitUnescaped(text, ",")
      .map((answer) => answer.trim())
      .filter((answer) => answer !== "");
    if (acceptedAnswers.length === 0) {
      diagnostics.push({
        severity: "error",
        code: "E_EMPTY_BLANK",
        message: `Blank ${index + 1} has no accepted answers`,
        ...positionOf(item),
      });
      return;
    }
    const blank: ClozeBlankInput = {
      id,
      acceptedAnswers,
      caseSensitive: settings["caseSensitive"] === "true",
    };
    if (settings["placeholder"] !== undefined) {
      blank.placeholder = settings["placeholder"];
    }
    blanks.push(blank);
  });
  return blanks;
}

function parseRubricDirective(
  node: ContainerDirectiveNode,
  diagnostics: Diagnostic[],
): { id: string; criterion: string; points: number }[] {
  const list = findList(node);
  if (list === undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_MISSING_LIST",
      message: ":::rubric must contain a list (- [2] Criterion)",
      ...positionOf(node),
    });
    return [];
  }
  const rubric: { id: string; criterion: string; points: number }[] = [];
  list.children.forEach((item, index) => {
    const text = stringifyNodes(item.children);
    const match = /^\\?\[(\d+(?:\.\d+)?)\\?\]\s*([\s\S]+)$/.exec(text);
    if (match?.[1] === undefined || match[2] === undefined) {
      diagnostics.push({
        severity: "error",
        code: "E_INVALID_RUBRIC_ITEM",
        message: `Rubric item ${index + 1} must start with a point weight, e.g. "- [2] Criterion"`,
        ...positionOf(item),
      });
      return;
    }
    const { id, text: criterion } = stripIdPrefix(match[2].trim(), `r${index + 1}`);
    rubric.push({ id, criterion, points: Number(match[1]) });
  });
  return rubric;
}

function parseKeywordsDirective(
  node: ContainerDirectiveNode,
  source: string,
  diagnostics: Diagnostic[],
): { term: string; weight: number; caseSensitive: boolean }[] {
  const list = findList(node);
  if (list === undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_MISSING_LIST",
      message: ":::keywords must contain a list (- term (weight=2))",
      ...positionOf(node),
    });
    return [];
  }
  const keywords: { term: string; weight: number; caseSensitive: boolean }[] = [];
  list.children.forEach((item, index) => {
    let text = rawItemText(item, source);
    const settings: Record<string, string> = {};
    // Only a trailing group made of known settings is read, so a term such as
    // `f(x)` keeps its parentheses.
    let group = KEYWORD_SETTINGS_GROUP.exec(text);
    while (group?.[1] !== undefined) {
      for (const match of group[1].matchAll(ATTRIBUTE_ENTRY)) {
        if (match[1] !== undefined && match[2] !== undefined) {
          settings[match[1]] = unquote(match[2]);
        }
      }
      text = text.slice(0, group.index).trim();
      group = KEYWORD_SETTINGS_GROUP.exec(text);
    }
    if (text === "") {
      diagnostics.push({
        severity: "error",
        code: "E_EMPTY_KEYWORD",
        message: `Keyword ${index + 1} is empty`,
        ...positionOf(item),
      });
      return;
    }
    keywords.push({
      term: text,
      weight: settings["weight"] === undefined ? 1 : Number(settings["weight"]),
      caseSensitive: settings["caseSensitive"] === "true",
    });
  });
  return keywords;
}

function parseOrderDirective(
  node: ContainerDirectiveNode,
  diagnostics: Diagnostic[],
): { id: string; text: string }[] {
  const list = findList(node);
  if (list === undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_MISSING_LIST",
      message: ":::order must contain an ordered list (1. First)",
      ...positionOf(node),
    });
    return [];
  }
  return list.children.map((item, index) =>
    stripIdPrefix(stringifyNodes(item.children), `item-${index + 1}`),
  );
}

function parsePairsDirective(
  node: ContainerDirectiveNode,
  source: string,
  diagnostics: Diagnostic[],
): { id: string; left: string; right: string }[] {
  const list = findList(node);
  if (list === undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_MISSING_LIST",
      message: ":::pairs must contain a list (- left :: right)",
      ...positionOf(node),
    });
    return [];
  }
  const pairs: { id: string; left: string; right: string }[] = [];
  list.children.forEach((item, index) => {
    const { id, text } = stripIdPrefix(rawItemText(item, source), `pair-${index + 1}`);
    // The first unescaped `::` separates the sides; `\::` is a literal `::`.
    const [left, ...rest] = splitUnescaped(text, "::");
    if (left === undefined || rest.length === 0) {
      diagnostics.push({
        severity: "error",
        code: "E_INVALID_PAIR",
        message: `Pair ${index + 1} must be written as "- left :: right"`,
        ...positionOf(item),
      });
      return;
    }
    pairs.push({ id, left: left.trim(), right: rest.join("::").trim() });
  });
  return pairs;
}

function parseStringListDirective(node: ContainerDirectiveNode): string[] {
  const list = findList(node);
  if (list === undefined) {
    return [];
  }
  return list.children.map((item) => stringifyNodes(item.children)).filter((text) => text !== "");
}

function parseQuestion(
  heading: Heading,
  nodes: readonly RootContent[],
  index: number,
  source: string,
  diagnostics: Diagnostic[],
): Record<string, unknown> {
  const position = positionOf(heading);
  const headingInfo = parseHeadingText(stringifyInline(heading.children));
  const question: Record<string, unknown> = {};

  if (headingInfo.id === undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_MISSING_QUESTION_ID",
      message: "Question heading is missing an id; use `## Title {#id type=...}`",
      ...position,
    });
    question["id"] = `missing-id-${index + 1}`;
  } else {
    question["id"] = headingInfo.id;
  }
  if (headingInfo.title !== undefined) {
    question["title"] = headingInfo.title;
  }

  const typeValue = headingInfo.attributes["type"];
  let questionType: QuestionType | undefined;
  if (typeValue === undefined) {
    diagnostics.push({
      severity: "error",
      code: "E_MISSING_QUESTION_TYPE",
      message: "Question heading is missing type=...",
      ...position,
    });
  } else if (!(QUESTION_TYPES as readonly string[]).includes(typeValue)) {
    diagnostics.push({
      severity: "error",
      code: "E_UNKNOWN_QUESTION_TYPE",
      message: `Unknown question type "${typeValue}"; expected one of ${QUESTION_TYPES.join(", ")}`,
      ...position,
    });
  } else {
    questionType = typeValue as QuestionType;
    question["type"] = questionType;
  }

  applyHeadingAttributes(question, headingInfo.attributes, position, diagnostics);

  const promptNodes: RootContent[] = [];
  const directives = new Map<string, ContainerDirectiveNode>();
  for (const node of nodes) {
    if (node.type === "containerDirective") {
      if (!QUESTION_DIRECTIVES.has(node.name)) {
        diagnostics.push({
          severity: "error",
          code: node.name === "regex" ? "E_MISPLACED_DIRECTIVE" : "E_UNKNOWN_DIRECTIVE",
          message:
            node.name === "regex"
              ? ":::regex must be nested inside :::answers"
              : `Unknown directive ":::${node.name}"`,
          ...positionOf(node),
        });
        continue;
      }
      if (directives.has(node.name)) {
        diagnostics.push({
          severity: "error",
          code: "E_DUPLICATE_DIRECTIVE",
          message: `Duplicate ":::${node.name}" directive`,
          ...positionOf(node),
        });
        continue;
      }
      directives.set(node.name, node);
    } else if (node.type === "leafDirective" || node.type === "textDirective") {
      diagnostics.push({
        severity: "error",
        code: "E_INVALID_DIRECTIVE_FORM",
        message: `Directive "${node.name}" must use container syntax (:::${node.name})`,
        ...positionOf(node),
      });
    } else {
      promptNodes.push(node);
    }
  }

  const prompt = stringifyNodes(promptNodes);
  if (prompt !== "") {
    question["prompt"] = prompt;
  }

  const consumed = new Set<string>();
  const take = (name: string): ContainerDirectiveNode | undefined => {
    const node = directives.get(name);
    if (node !== undefined) {
      consumed.add(name);
    }
    return node;
  };

  const hint = take("hint");
  if (hint !== undefined) {
    question["hint"] = directiveMarkdown(hint);
  }
  const explanation = take("explanation");
  if (explanation !== undefined) {
    question["explanation"] = directiveMarkdown(explanation);
  }

  switch (questionType) {
    case "single-choice": {
      const optionsNode = take("options");
      if (optionsNode === undefined) {
        diagnostics.push({
          severity: "error",
          code: "E_MISSING_DIRECTIVE",
          message: "single-choice requires an :::options block",
          ...position,
        });
        break;
      }
      const { options, checkedIds } = parseOptionsDirective(optionsNode, diagnostics);
      question["options"] = options;
      if (checkedIds.length === 1 && checkedIds[0] !== undefined) {
        question["correctOptionId"] = checkedIds[0];
      } else if (checkedIds.length === 0) {
        diagnostics.push({
          severity: "error",
          code: "E_MISSING_CORRECT_OPTION",
          message: "single-choice :::options must mark exactly one correct option with [x]",
          ...positionOf(optionsNode),
        });
      } else {
        diagnostics.push({
          severity: "error",
          code: "E_MULTIPLE_CORRECT_OPTIONS",
          message: "single-choice :::options must mark exactly one correct option with [x]",
          ...positionOf(optionsNode),
        });
      }
      break;
    }
    case "multi-select": {
      const optionsNode = take("options");
      if (optionsNode === undefined) {
        diagnostics.push({
          severity: "error",
          code: "E_MISSING_DIRECTIVE",
          message: "multi-select requires an :::options block",
          ...position,
        });
        break;
      }
      const { options, checkedIds } = parseOptionsDirective(optionsNode, diagnostics);
      question["options"] = options;
      question["correctOptionIds"] = checkedIds;
      break;
    }
    case "true-false": {
      const optionsNode = take("options");
      if (optionsNode !== undefined) {
        const { options, checkedIds } = parseOptionsDirective(optionsNode, diagnostics);
        if (options.length !== 2) {
          diagnostics.push({
            severity: "error",
            code: "E_INVALID_TRUE_FALSE_OPTIONS",
            message: "true-false :::options must contain exactly 2 items (true label, false label)",
            ...positionOf(optionsNode),
          });
        }
        const [trueOption, falseOption] = options;
        if (trueOption !== undefined && falseOption !== undefined) {
          question["labels"] = { true: trueOption.text, false: falseOption.text };
        }
        const checkedIndex = options.findIndex((option) => checkedIds.includes(option.id));
        if (checkedIndex === 0) {
          question["correctAnswer"] = true;
        } else if (checkedIndex === 1) {
          question["correctAnswer"] = false;
        }
      }
      break;
    }
    case "short-answer": {
      const answersNode = take("answers");
      if (answersNode !== undefined) {
        const { acceptedAnswers, regexPattern, regexFlags } = parseAnswersDirective(
          answersNode,
          source,
          diagnostics,
        );
        // Flags are not stored; only `i` is meaningful, and it must agree with
        // caseSensitive (which already controls case-insensitive matching).
        if (
          regexFlags !== undefined &&
          (/[^i]/.test(regexFlags) || question["caseSensitive"] === true)
        ) {
          diagnostics.push({
            severity: "error",
            code: "E_UNSUPPORTED_REGEX_FLAGS",
            message: `Regex flags "${regexFlags}" are not supported; matching is case-insensitive unless caseSensitive=true, and no other flags apply`,
            ...positionOf(answersNode),
          });
        }
        question["acceptedAnswers"] = acceptedAnswers;
        if (regexPattern !== undefined) {
          question["regexPattern"] = regexPattern;
        }
      }
      break;
    }
    case "long-answer": {
      const sampleAnswer = take("sample-answer");
      if (sampleAnswer !== undefined) {
        question["sampleAnswer"] = directiveMarkdown(sampleAnswer);
      }
      const rubric = take("rubric");
      if (rubric !== undefined) {
        question["rubric"] = parseRubricDirective(rubric, diagnostics);
      }
      const keywords = take("keywords");
      if (keywords !== undefined) {
        question["keywords"] = parseKeywordsDirective(keywords, source, diagnostics);
      }
      break;
    }
    case "ordering": {
      const order = take("order");
      if (order !== undefined) {
        question["items"] = parseOrderDirective(order, diagnostics);
      }
      break;
    }
    case "matching": {
      const pairs = take("pairs");
      if (pairs !== undefined) {
        question["pairs"] = parsePairsDirective(pairs, source, diagnostics);
      }
      const distractors = take("distractors");
      if (distractors !== undefined) {
        question["distractors"] = parseStringListDirective(distractors);
      }
      break;
    }
    case "terminal-output": {
      const optionsNode = take("options");
      if (optionsNode === undefined) {
        diagnostics.push({
          severity: "error",
          code: "E_MISSING_DIRECTIVE",
          message: "terminal-output requires an :::options block",
          ...position,
        });
        break;
      }
      const { options, checkedIds } = parseOptionsDirective(optionsNode, diagnostics);
      question["options"] = options;
      if (checkedIds.length === 1 && checkedIds[0] !== undefined) {
        question["correctOptionId"] = checkedIds[0];
      } else {
        diagnostics.push({
          severity: "error",
          code: checkedIds.length === 0 ? "E_MISSING_CORRECT_OPTION" : "E_MULTIPLE_CORRECT_OPTIONS",
          message: "terminal-output :::options must mark exactly one correct option with [x]",
          ...positionOf(optionsNode),
        });
      }
      if (question["command"] === undefined) {
        diagnostics.push({
          severity: "error",
          code: "E_MISSING_COMMAND",
          message: "terminal-output requires command=... on the heading",
          ...position,
        });
      }
      break;
    }
    case "cloze": {
      const blanksNode = take("blanks");
      if (blanksNode !== undefined) {
        question["blanks"] = parseBlanksDirective(blanksNode, source, diagnostics);
      }
      break;
    }
    case undefined:
      break;
  }

  for (const [name, node] of directives) {
    if (!consumed.has(name)) {
      diagnostics.push({
        severity: "error",
        code: "E_UNEXPECTED_DIRECTIVE",
        message: `:::${name} is not valid for ${questionType ?? "this question"}`,
        ...positionOf(node),
      });
    }
  }

  return question;
}

/** A line with only colons (`:::`), which closes a container directive. */
const DIRECTIVE_FENCE = /(?:^|\n)[ \t]*:{3,}[ \t]*$/;

/**
 * Reports container directives that were never closed. An unclosed `:::name`
 * runs to the end of the file (or of its parent), so it swallows every later
 * question heading: that is an error naming the heading. An unclosed
 * directive at the very end of the file still parses as meant, so it gets a
 * warning.
 */
function checkUnclosedDirectives(tree: Root, source: string, diagnostics: Diagnostic[]): void {
  // Inside a directive already reported as unclosed, nested ones are only
  // broken as a consequence, so they get no second report.
  const visit = (node: Root | RootContent, insideReported: boolean): void => {
    if (!("children" in node)) {
      return;
    }
    let reported = insideReported;
    if (node.type === "containerDirective") {
      const heading = node.children.find(
        (child): child is Heading => child.type === "heading" && child.depth <= 2,
      );
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      const raw = start === undefined || end === undefined ? "" : source.slice(start, end);
      if (heading !== undefined) {
        const line = heading.position?.start.line;
        diagnostics.push({
          severity: "error",
          code: "E_UNCLOSED_DIRECTIVE",
          message: `":::${node.name}" is not closed, so the heading "${stringifyInline(heading.children)}"${line === undefined ? "" : ` (line ${line})`} and everything after it ended up inside it. Add a ":::" line where the directive ends.`,
          ...positionOf(node),
        });
        reported = true;
      } else if (!insideReported && raw !== "" && !DIRECTIVE_FENCE.test(raw.trimEnd())) {
        diagnostics.push({
          severity: "warning",
          code: "W_UNCLOSED_DIRECTIVE",
          message: `":::${node.name}" is not closed; add a ":::" line where it ends.`,
          ...positionOf(node),
        });
      }
    }
    for (const child of node.children as RootContent[]) {
      visit(child, reported);
    }
  };
  visit(tree, false);
}

/**
 * Parses a Markdown quiz (YAML frontmatter + `## Title {#id type=...}` headings
 * + `:::directive` containers) into the canonical `QuizDocument`
 * (see docs/SCHEMA.md §5).
 */
export function parseQuizMarkdown(
  source: string,
  options: ParseMarkdownOptions = {},
): MarkdownQuizParseResult {
  const tree: Root = parseProcessor.parse(source);
  const diagnostics: Diagnostic[] = [];
  const questionPositions = new Map<number, SourcePosition>();

  const [firstChild, ...restChildren] = tree.children;
  let frontmatter: Record<string, unknown> = {};
  let frontmatterPosition: SourcePosition = { line: 1, column: 1 };
  let contentNodes: RootContent[] = tree.children;
  if (firstChild?.type === "yaml") {
    frontmatterPosition = positionOf(firstChild);
    frontmatter = parseFrontmatter(firstChild.value, frontmatterPosition, diagnostics);
    contentNodes = restChildren;
  }

  checkUnclosedDirectives(tree, source, diagnostics);

  const groups: { heading: Heading; nodes: RootContent[] }[] = [];
  const introNodes: RootContent[] = [];
  for (const node of contentNodes) {
    if (node.type === "heading" && node.depth === 2) {
      groups.push({ heading: node, nodes: [] });
    } else if (groups.length === 0) {
      introNodes.push(node);
    } else {
      groups[groups.length - 1]?.nodes.push(node);
    }
  }

  const questions = groups.map((group, index) => {
    questionPositions.set(index, positionOf(group.heading));
    return parseQuestion(group.heading, group.nodes, index, source, diagnostics);
  });

  const intro = stringifyNodes(introNodes);
  const document: Record<string, unknown> = {
    ...frontmatter,
    ...(intro !== "" ? { intro } : {}),
    questions,
  };

  const validation = QuizDocumentSchema.safeParse(document);
  if (!validation.success) {
    for (const issue of validation.error.issues) {
      const [first, second] = issue.path;
      const position =
        first === "questions" && typeof second === "number"
          ? (questionPositions.get(second) ?? frontmatterPosition)
          : frontmatterPosition;
      diagnostics.push(issueToDiagnostic(issue, { file: options.file, position }));
    }
  }

  // Parser diagnostics carry a line and column; give them the file too.
  const located =
    options.file === undefined
      ? diagnostics
      : diagnostics.map((entry) =>
          entry.file === undefined ? { ...entry, file: options.file } : entry,
        );
  const warnings = located.filter((entry) => entry.severity === "warning");
  if (!validation.success || warnings.length < located.length) {
    return { ok: false, diagnostics: located };
  }
  return {
    ok: true,
    quiz: validation.data,
    diagnostics: [...warnings, ...lintQuiz(validation.data, options.file)],
  };
}
