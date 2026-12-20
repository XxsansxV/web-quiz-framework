import { stringify as stringifyYaml } from "yaml";
import {
  QuizSettingsSchema,
  type ClozeQuestion,
  type Keyword,
  type MatchingQuestion,
  type OrderingQuestion,
  type Question,
  type QuizDocument,
  type RubricCriterion,
  type ShortAnswerQuestion,
  type TrueFalseQuestion,
} from "../schema";

export type QuizOutputFormat = "json" | "md";

/** Serializes a canonical quiz document as pretty-printed JSON. */
export function serializeQuizToJson(quiz: QuizDocument): string {
  return `${JSON.stringify(quiz, null, 2)}\n`;
}

const DEFAULT_SETTINGS = QuizSettingsSchema.parse({});

function frontmatterFor(quiz: QuizDocument): Record<string, unknown> {
  const frontmatter: Record<string, unknown> = {};
  if (quiz.$schema !== undefined) {
    frontmatter["$schema"] = quiz.$schema;
  }
  frontmatter["schemaVersion"] = quiz.schemaVersion;
  frontmatter["id"] = quiz.id;
  if (quiz.slug !== undefined) {
    frontmatter["slug"] = quiz.slug;
  }
  frontmatter["title"] = quiz.title;
  if (quiz.description !== "") {
    frontmatter["description"] = quiz.description;
  }
  if (quiz.lang !== undefined) {
    frontmatter["lang"] = quiz.lang;
  }
  if (quiz.cover !== undefined) {
    frontmatter["cover"] = quiz.cover;
  }
  if (quiz.category !== undefined) {
    frontmatter["category"] = quiz.category;
  }
  if (quiz.difficulty !== undefined) {
    frontmatter["difficulty"] = quiz.difficulty;
  }
  if (quiz.tags.length > 0) {
    frontmatter["tags"] = quiz.tags;
  }
  if (quiz.filters !== undefined && Object.keys(quiz.filters).length > 0) {
    // One value reads as `grade: "7"`, several as a list.
    frontmatter["filters"] = Object.fromEntries(
      Object.entries(quiz.filters).map(([key, values]) => [
        key,
        values.length === 1 ? values[0] : values,
      ]),
    );
  }
  if (quiz.author !== undefined) {
    frontmatter["author"] = quiz.author;
  }
  if (quiz.customCss !== undefined) {
    frontmatter["customCss"] = quiz.customCss;
  }
  if (quiz.socialImage !== undefined) {
    frontmatter["socialImage"] = quiz.socialImage;
  }
  if (quiz.estimatedMinutes !== undefined) {
    frontmatter["estimatedMinutes"] = quiz.estimatedMinutes;
  }
  const settings = Object.fromEntries(
    Object.entries(quiz.settings).filter(
      ([key, value]) => value !== DEFAULT_SETTINGS[key as keyof typeof DEFAULT_SETTINGS],
    ),
  );
  if (Object.keys(settings).length > 0) {
    frontmatter["settings"] = settings;
  }
  return frontmatter;
}

function directive(name: string, body: string, fence = ":::"): string {
  return `${fence}${name}\n${body}\n${fence}`;
}

function listItem(marker: string, text: string, prefix = ""): string {
  return `${marker}${prefix}${text.replace(/\n/g, "\n  ")}`;
}

/** Only emits `{#id}` when the id would not be regenerated identically. */
function idPrefix(id: string, autoId: string): string {
  return id === autoId ? "" : `{#${id}} `;
}

/** Quotes heading attribute values that contain spaces or punctuation. */
function attributeValue(value: string): string {
  if (/^[A-Za-z0-9_.,-]+$/.test(value)) {
    return value;
  }
  if (!value.includes('"')) {
    return `"${value}"`;
  }
  if (!value.includes("'")) {
    return `'${value}'`;
  }
  return `"${value.replace(/"/g, "")}"`;
}

function optionsBlock(
  options: readonly { id: string; text: string }[],
  correctIds: ReadonlySet<string>,
): string {
  const items = options.map((option, index) =>
    listItem(
      `- [${correctIds.has(option.id) ? "x" : " "}] `,
      option.text,
      idPrefix(option.id, `opt-${index + 1}`),
    ),
  );
  return directive("options", items.join("\n"));
}

/** Escapes `\,` so the parser doesn't read it as an escaped comma. */
function escapeBackslashComma(text: string): string {
  return text.replace(/\\,/g, "\\\\,");
}

/** An accepted answer as a list item: `\/x/` keeps `/x/` from reading as a regex. */
function answerText(answer: string): string {
  const text = escapeBackslashComma(answer);
  return text.startsWith("/") ? `\\${text}` : text;
}

function answersBlock(question: ShortAnswerQuestion): string {
  const parts: string[] = [];
  if (question.acceptedAnswers.length > 0) {
    parts.push(
      question.acceptedAnswers.map((answer) => listItem("- ", answerText(answer))).join("\n"),
    );
  }
  if (question.regexPattern !== undefined) {
    parts.push(directive("regex", question.regexPattern));
  }
  // A nested :::regex needs a longer outer fence so the inner fence closes only it.
  return directive(
    "answers",
    parts.join("\n\n"),
    question.regexPattern === undefined ? ":::" : "::::",
  );
}

function rubricItems(rubric: readonly RubricCriterion[]): string {
  return rubric
    .map((criterion, index) =>
      listItem(
        "- ",
        criterion.criterion,
        `[${criterion.points}] ${idPrefix(criterion.id, `r${index + 1}`)}`,
      ),
    )
    .join("\n");
}

function keywordItems(keywords: readonly Keyword[]): string {
  return keywords
    .map((keyword) => {
      const extras: string[] = [];
      if (keyword.weight !== 1) {
        extras.push(`weight=${keyword.weight}`);
      }
      if (keyword.caseSensitive) {
        extras.push("caseSensitive=true");
      }
      const suffix = extras.length === 0 ? "" : ` (${extras.join(" ")})`;
      return listItem("- ", `${keyword.term}${suffix}`);
    })
    .join("\n");
}

/**
 * Markdown has no `correctOrder` syntax: the `:::order` list *is* the correct
 * order, so items are written in `correctOrder` when one is given.
 */
function orderItems(question: OrderingQuestion): string {
  const byId = new Map(question.items.map((item) => [item.id, item]));
  const ordered =
    question.correctOrder === undefined
      ? question.items
      : question.correctOrder.flatMap((id) => {
          const item = byId.get(id);
          return item === undefined ? [] : [item];
        });
  return ordered
    .map((item, index) =>
      listItem(`${index + 1}. `, item.text, idPrefix(item.id, `item-${index + 1}`)),
    )
    .join("\n");
}

/** `443, https (caseSensitive=true placeholder="port")` for one cloze blank. */
function blankText(blank: ClozeQuestion["blanks"][number]): string {
  const settings: string[] = [];
  if (blank.caseSensitive) {
    settings.push("caseSensitive=true");
  }
  if (blank.placeholder !== undefined) {
    settings.push(`placeholder=${attributeValue(blank.placeholder)}`);
  }
  // Commas separate answers, so a comma inside an answer is written as `\,`.
  const answers = blank.acceptedAnswers
    .map((answer) => escapeBackslashComma(answer).replace(/(?<!\\),/g, "\\,"))
    .join(", ");
  return settings.length === 0 ? answers : `${answers} (${settings.join(" ")})`;
}

function pairItems(pairs: MatchingQuestion["pairs"]): string {
  return pairs
    .map((pair, index) =>
      listItem(
        "- ",
        // The first `::` separates the sides, so one inside `left` is escaped.
        `${pair.left.replace(/::/g, "\\::")} :: ${pair.right}`,
        idPrefix(pair.id, `pair-${index + 1}`),
      ),
    )
    .join("\n");
}

function trueFalseOptions(question: TrueFalseQuestion): string {
  return optionsBlock(
    [
      { id: "opt-1", text: question.labels.true },
      { id: "opt-2", text: question.labels.false },
    ],
    new Set(question.correctAnswer ? ["opt-1"] : ["opt-2"]),
  );
}

function questionHeading(question: Question): string {
  const attributes = [`#${question.id}`, `type=${question.type}`];
  if (question.points !== 1) {
    attributes.push(`points=${question.points}`);
  }
  if ("scoring" in question && question.scoring !== "exact") {
    attributes.push(`scoring=${question.scoring}`);
  }
  if (question.type === "short-answer") {
    if (question.caseSensitive) {
      attributes.push("caseSensitive=true");
    }
    if (!question.trimWhitespace) {
      attributes.push("trim=false");
    }
    if (!question.normalizeWhitespace) {
      attributes.push("normalizeWhitespace=false");
    }
  }
  if (question.type === "long-answer") {
    if (question.gradingMode !== "self-assessment") {
      attributes.push(`grading=${question.gradingMode}`);
    }
    if (question.minWords !== undefined) {
      attributes.push(`minWords=${question.minWords}`);
    }
    if (question.maxWords !== undefined) {
      attributes.push(`maxWords=${question.maxWords}`);
    }
  }
  if (
    (question.type === "short-answer" || question.type === "long-answer") &&
    question.placeholder !== undefined
  ) {
    attributes.push(`placeholder=${attributeValue(question.placeholder)}`);
  }
  if (question.tags.length > 0) {
    attributes.push(`tags=${question.tags.join(",")}`);
  }
  if (question.pool !== undefined) {
    attributes.push(`pool=${attributeValue(question.pool)}`);
  }
  if (question.type === "terminal-output") {
    attributes.push(`command=${attributeValue(question.command)}`);
    if (question.shell !== "bash") {
      attributes.push(`shell=${attributeValue(question.shell)}`);
    }
  }
  const title = question.title === undefined ? "" : `${question.title} `;
  return `## ${title}{${attributes.join(" ")}}`;
}

/** Serializes one question as a Markdown heading, prompt, and directives. */
export function serializeQuestionToMarkdown(question: Question): string {
  const blocks: string[] = [questionHeading(question), question.prompt];

  switch (question.type) {
    case "single-choice":
      blocks.push(optionsBlock(question.options, new Set([question.correctOptionId])));
      break;
    case "multi-select":
      blocks.push(optionsBlock(question.options, new Set(question.correctOptionIds)));
      break;
    case "true-false":
      blocks.push(trueFalseOptions(question));
      break;
    case "short-answer":
      blocks.push(answersBlock(question));
      break;
    case "long-answer":
      if (question.sampleAnswer !== undefined) {
        blocks.push(directive("sample-answer", question.sampleAnswer));
      }
      if (question.rubric !== undefined) {
        blocks.push(directive("rubric", rubricItems(question.rubric)));
      }
      if (question.keywords !== undefined) {
        blocks.push(directive("keywords", keywordItems(question.keywords)));
      }
      break;
    case "ordering":
      blocks.push(directive("order", orderItems(question)));
      break;
    case "matching":
      blocks.push(directive("pairs", pairItems(question.pairs)));
      if (question.distractors.length > 0) {
        blocks.push(
          directive(
            "distractors",
            question.distractors.map((distractor) => listItem("- ", distractor)).join("\n"),
          ),
        );
      }
      break;
    case "terminal-output":
      blocks.push(optionsBlock(question.options, new Set([question.correctOptionId])));
      break;
    case "cloze":
      blocks.push(
        directive(
          "blanks",
          question.blanks
            .map((blank) => listItem("- ", blankText(blank), `{#${blank.id}} `))
            .join("\n"),
        ),
      );
      break;
  }

  if (question.hint !== undefined) {
    blocks.push(directive("hint", question.hint));
  }
  if (question.explanation !== undefined) {
    blocks.push(directive("explanation", question.explanation));
  }
  return blocks.join("\n\n");
}

/** Serializes a canonical quiz document as a Markdown quiz file. */
export function serializeQuizToMarkdown(quiz: QuizDocument): string {
  const frontmatter = `---\n${stringifyYaml(frontmatterFor(quiz))}---`;
  const blocks = [frontmatter];
  if (quiz.intro !== undefined) {
    blocks.push(quiz.intro);
  }
  for (const question of quiz.questions) {
    blocks.push(serializeQuestionToMarkdown(question));
  }
  return `${blocks.join("\n\n")}\n`;
}

/** Serializes a quiz document to the requested authoring format. */
export function serializeQuiz(quiz: QuizDocument, format: QuizOutputFormat): string {
  return format === "json" ? serializeQuizToJson(quiz) : serializeQuizToMarkdown(quiz);
}
