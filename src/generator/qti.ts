import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Element } from "hast";
import { compileQuiz, toQtiXhtml, type MediaAssetIssue } from "../content";
import type { CompiledQuestion, QuizDocument } from "../schema";
import { resolveQuizSlug } from "../schema";

export interface QtiExportOptions {
  /** Directory of the quiz source file; relative media resolves against it (default: cwd). */
  sourceDir?: string;
}

export interface QtiExportResult {
  output: string;
  files: string[];
  /** Content issues (e.g. missing media). Nothing is written when one is an error. */
  issues: MediaAssetIssue[];
}

/** QTI identifier → original quiz id, written to `wqf-id-map.json`. */
interface IdMap {
  test: Record<string, string>;
  items: Record<string, { question: string; choices: Record<string, string> }>;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Formats a score for XML: plain decimal, no exponent, trailing zeros trimmed. */
function num(value: number): string {
  return Number(value.toFixed(6)).toString();
}

/**
 * Makes QTI identifiers (letter or `_` first; letters, digits, `_`, `-`, `.`):
 * every id gets a type prefix, invalid characters become `_`, and clashes get
 * a numeric suffix.
 */
class Identifiers {
  private readonly used = new Set<string>();
  readonly original = new Map<string, string>();

  make(prefix: string, id: string): string {
    const base = `${prefix}${id.replace(/[^A-Za-z0-9_.-]/g, "_")}`;
    let candidate = base;
    for (let suffix = 2; this.used.has(candidate); suffix += 1) {
      candidate = `${base}_${suffix}`;
    }
    this.used.add(candidate);
    this.original.set(candidate, id);
    return candidate;
  }
}

const SCORE_DECLARATION = `<outcomeDeclaration identifier="SCORE" cardinality="single" baseType="float"><defaultValue><value>0</value></defaultValue></outcomeDeclaration>`;
const MAXSCORE = (points: number): string =>
  `<outcomeDeclaration identifier="MAXSCORE" cardinality="single" baseType="float"><defaultValue><value>${num(points)}</value></defaultValue></outcomeDeclaration>`;

/** `SCORE = points` when RESPONSE equals the correct response. */
function matchCorrect(points: number, response = "RESPONSE"): string {
  return `<responseProcessing><responseCondition><responseIf><match><variable identifier="${response}"/><correct identifier="${response}"/></match><setOutcomeValue identifier="SCORE"><baseValue baseType="float">${num(points)}</baseValue></setOutcomeValue></responseIf></responseCondition></responseProcessing>`;
}

/** `SCORE = mapResponse(RESPONSE)` (bounded by the mapping). */
const MAP_RESPONSE = `<responseProcessing><setOutcomeValue identifier="SCORE"><mapResponse identifier="RESPONSE"/></setOutcomeValue></responseProcessing>`;

function choices(
  tag: string,
  list: readonly { id: string; html: string }[],
  attributes = "",
): string {
  return list
    .map(
      (choice) =>
        `<${tag} identifier="${choice.id}"${attributes}>${toQtiXhtml(choice.html)}</${tag}>`,
    )
    .join("");
}

interface RenderedItem {
  identifier: string;
  xml: string;
  choices: Record<string, string>;
}

function renderItem(
  question: CompiledQuestion,
  identifier: string,
  shuffleOptions: boolean,
): RenderedItem {
  const ids = new Identifiers();
  const choiceId = new Map<string, string>();
  const choice = (prefix: string, id: string): string => {
    const key = `${prefix}${id}`;
    const existing = choiceId.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const made = ids.make(prefix, id);
    choiceId.set(key, made);
    return made;
  };

  const declarations: string[] = [];
  const body: string[] = [];
  let processing = "";
  let prompt = toQtiXhtml(question.prompt);
  const shuffle = shuffleOptions ? "true" : "false";

  switch (question.type) {
    case "single-choice":
    case "terminal-output": {
      if (question.type === "terminal-output") {
        body.push(
          `<pre><code>${escapeXml(`${question.shell === "powershell" ? "PS>" : "$"} ${question.command}`)}</code></pre>`,
        );
      }
      declarations.push(
        `<responseDeclaration identifier="RESPONSE" cardinality="single" baseType="identifier"><correctResponse><value>${choice("O_", question.correctOptionId)}</value></correctResponse></responseDeclaration>`,
      );
      body.push(
        `<choiceInteraction responseIdentifier="RESPONSE" shuffle="${shuffle}" maxChoices="1">${choices(
          "simpleChoice",
          question.options.map((option) => ({ id: choice("O_", option.id), html: option.text })),
        )}</choiceInteraction>`,
      );
      processing = matchCorrect(question.points);
      break;
    }
    case "multi-select": {
      const correct = new Set(question.correctOptionIds);
      const share = question.points / correct.size;
      // partial: max(0, (hits - wrong) / |correct|) * points, as in the engine.
      const mapping =
        question.scoring === "partial"
          ? `<mapping defaultValue="0" lowerBound="0" upperBound="${num(question.points)}">${question.options
              .map(
                (option) =>
                  `<mapEntry mapKey="${choice("O_", option.id)}" mappedValue="${num(correct.has(option.id) ? share : -share)}"/>`,
              )
              .join("")}</mapping>`
          : "";
      declarations.push(
        `<responseDeclaration identifier="RESPONSE" cardinality="multiple" baseType="identifier"><correctResponse>${question.correctOptionIds
          .map((id) => `<value>${choice("O_", id)}</value>`)
          .join("")}</correctResponse>${mapping}</responseDeclaration>`,
      );
      body.push(
        `<choiceInteraction responseIdentifier="RESPONSE" shuffle="${shuffle}" maxChoices="0">${choices(
          "simpleChoice",
          question.options.map((option) => ({ id: choice("O_", option.id), html: option.text })),
        )}</choiceInteraction>`,
      );
      processing = question.scoring === "partial" ? MAP_RESPONSE : matchCorrect(question.points);
      break;
    }
    case "true-false": {
      declarations.push(
        `<responseDeclaration identifier="RESPONSE" cardinality="single" baseType="identifier"><correctResponse><value>${question.correctAnswer ? "TRUE" : "FALSE"}</value></correctResponse></responseDeclaration>`,
      );
      body.push(
        `<choiceInteraction responseIdentifier="RESPONSE" shuffle="false" maxChoices="1"><simpleChoice identifier="TRUE">${escapeXml(question.labels.true)}</simpleChoice><simpleChoice identifier="FALSE">${escapeXml(question.labels.false)}</simpleChoice></choiceInteraction>`,
      );
      processing = matchCorrect(question.points);
      break;
    }
    case "short-answer": {
      // QTI string matching can ignore case but not extra whitespace, and has
      // no JavaScript regexes, so only the accepted answers are mapped.
      const caseSensitive = question.caseSensitive ? "true" : "false";
      declarations.push(
        `<responseDeclaration identifier="RESPONSE" cardinality="single" baseType="string">${
          question.acceptedAnswers.length > 0
            ? `<correctResponse><value>${escapeXml(question.acceptedAnswers[0] ?? "")}</value></correctResponse>`
            : ""
        }<mapping defaultValue="0" lowerBound="0" upperBound="${num(question.points)}">${question.acceptedAnswers
          .map(
            (answer) =>
              `<mapEntry mapKey="${escapeXml(answer)}" mappedValue="${num(question.points)}" caseSensitive="${caseSensitive}"/>`,
          )
          .join("")}</mapping></responseDeclaration>`,
      );
      body.push(`<textEntryInteraction responseIdentifier="RESPONSE" expectedLength="40"/>`);
      processing = MAP_RESPONSE;
      break;
    }
    case "long-answer": {
      declarations.push(
        `<responseDeclaration identifier="RESPONSE" cardinality="single" baseType="string"/>`,
      );
      body.push(`<extendedTextInteraction responseIdentifier="RESPONSE" expectedLines="6"/>`);
      // Scored by a person: there is no response processing.
      break;
    }
    case "ordering": {
      const correctOrder = question.correctOrder ?? question.items.map((item) => item.id);
      declarations.push(
        `<responseDeclaration identifier="RESPONSE" cardinality="ordered" baseType="identifier"><correctResponse>${correctOrder
          .map((id) => `<value>${choice("I_", id)}</value>`)
          .join("")}</correctResponse></responseDeclaration>`,
      );
      // Always shuffled: shown in source order, the items could already be correct.
      body.push(
        `<orderInteraction responseIdentifier="RESPONSE" shuffle="true">${choices(
          "simpleChoice",
          question.items.map((item) => ({ id: choice("I_", item.id), html: item.text })),
        )}</orderInteraction>`,
      );
      if (question.scoring === "partial") {
        // partial: (items in their correct position / items) * points.
        const share = question.points / correctOrder.length;
        processing = `<responseProcessing>${correctOrder
          .map(
            (id, index) =>
              `<responseCondition><responseIf><match><index n="${index + 1}"><variable identifier="RESPONSE"/></index><baseValue baseType="identifier">${choice("I_", id)}</baseValue></match><setOutcomeValue identifier="SCORE"><sum><variable identifier="SCORE"/><baseValue baseType="float">${num(share)}</baseValue></sum></setOutcomeValue></responseIf></responseCondition>`,
          )
          .join("")}</responseProcessing>`;
      } else {
        processing = matchCorrect(question.points);
      }
      break;
    }
    case "matching": {
      const share = question.points / question.pairs.length;
      const pairs = question.pairs.map((pair) => ({
        left: choice("L_", pair.id),
        right: choice("R_", pair.id),
      }));
      const rights = [
        ...question.pairs.map((pair) => ({ id: choice("R_", pair.id), html: pair.right })),
        ...question.distractors.map((html, index) => ({
          id: ids.make("R_", `distractor-${index + 1}`),
          html,
        })),
      ];
      const mapping =
        question.scoring === "partial"
          ? `<mapping defaultValue="0" lowerBound="0">${pairs
              .map(
                (pair) =>
                  `<mapEntry mapKey="${pair.left} ${pair.right}" mappedValue="${num(share)}"/>`,
              )
              .join("")}</mapping>`
          : "";
      declarations.push(
        `<responseDeclaration identifier="RESPONSE" cardinality="multiple" baseType="directedPair"><correctResponse>${pairs
          .map((pair) => `<value>${pair.left} ${pair.right}</value>`)
          .join("")}</correctResponse>${mapping}</responseDeclaration>`,
      );
      body.push(
        `<matchInteraction responseIdentifier="RESPONSE" shuffle="${shuffle}" maxAssociations="${pairs.length}"><simpleMatchSet>${choices(
          "simpleAssociableChoice",
          question.pairs.map((pair) => ({ id: choice("L_", pair.id), html: pair.left })),
          ` matchMax="1"`,
        )}</simpleMatchSet><simpleMatchSet>${choices("simpleAssociableChoice", rights, ` matchMax="1"`)}</simpleMatchSet></matchInteraction>`,
      );
      processing = question.scoring === "partial" ? MAP_RESPONSE : matchCorrect(question.points);
      break;
    }
    case "cloze": {
      // One text entry per blank, placed where the blank is in the prompt.
      const responses = new Map(
        question.blanks.map((blank) => [blank.id, ids.make("RESPONSE_", blank.id)]),
      );
      prompt = toQtiXhtml(question.prompt, {
        blank: (id): Element => ({
          type: "element",
          tagName: "textEntryInteraction",
          properties: { responseIdentifier: responses.get(id) ?? "RESPONSE", expectedLength: "15" },
          children: [],
        }),
      });
      for (const blank of question.blanks) {
        const caseSensitive = blank.caseSensitive ? "true" : "false";
        declarations.push(
          `<responseDeclaration identifier="${responses.get(blank.id) ?? ""}" cardinality="single" baseType="string"><correctResponse><value>${escapeXml(blank.acceptedAnswers[0] ?? "")}</value></correctResponse><mapping defaultValue="0" lowerBound="0" upperBound="1">${blank.acceptedAnswers
            .map(
              (answer) =>
                `<mapEntry mapKey="${escapeXml(answer)}" mappedValue="1" caseSensitive="${caseSensitive}"/>`,
            )
            .join("")}</mapping></responseDeclaration>`,
        );
      }
      // Each correct blank maps to 1. partial: (correct / blanks) * points;
      // exact: points only when every blank is correct.
      const correctCount = `<sum>${[...responses.values()]
        .map((response) => `<mapResponse identifier="${response}"/>`)
        .join("")}</sum>`;
      const total = question.blanks.length;
      processing =
        question.scoring === "partial"
          ? `<responseProcessing><setOutcomeValue identifier="SCORE"><product>${correctCount}<baseValue baseType="float">${num(question.points / total)}</baseValue></product></setOutcomeValue></responseProcessing>`
          : `<responseProcessing><responseCondition><responseIf><equal toleranceMode="exact">${correctCount}<baseValue baseType="float">${total}</baseValue></equal><setOutcomeValue identifier="SCORE"><baseValue baseType="float">${num(question.points)}</baseValue></setOutcomeValue></responseIf></responseCondition></responseProcessing>`;
      break;
    }
  }

  const title = question.title ?? `Question ${question.id}`;
  return {
    identifier,
    choices: Object.fromEntries(ids.original),
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<assessmentItem xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="${identifier}" title="${escapeXml(title)}" adaptive="false" timeDependent="false">
  ${declarations.join("\n  ")}
  ${SCORE_DECLARATION}
  ${MAXSCORE(question.points)}
  <itemBody>
    <div class="prompt">${prompt}</div>
    ${body.join("\n    ")}
  </itemBody>
  ${processing}
</assessmentItem>
`,
  };
}

/**
 * Writes a QTI 2.1 package directory: manifest, assessment test, one item per
 * question, copied media, and `wqf-id-map.json` mapping QTI identifiers back
 * to quiz ids. Rich text is exported as compiled XHTML (math as MathML).
 */
export async function writeQtiPackage(
  quiz: QuizDocument,
  outDir: string,
  options: QtiExportOptions = {},
): Promise<QtiExportResult> {
  const compiled = await compileQuiz(quiz, {
    sourceDir: options.sourceDir ?? process.cwd(),
    // Items live in items/, media in media/.
    mediaUrlBase: "../media/",
  });
  if (compiled.issues.some((issue) => (issue.severity ?? "error") === "error")) {
    return { output: outDir, files: [], issues: compiled.issues };
  }

  const slug = resolveQuizSlug(quiz);
  const itemIds = new Identifiers();
  const testId = itemIds.make("T_", slug);
  const items = compiled.quiz.questions.map((question) =>
    renderItem(question, itemIds.make("Q_", question.id), quiz.settings.shuffleOptions),
  );
  const files: string[] = [];

  mkdirSync(join(outDir, "items"), { recursive: true });
  for (const item of items) {
    const file = `items/${item.identifier}.xml`;
    writeFileSync(join(outDir, file), item.xml, "utf8");
    files.push(file);
  }

  const media: string[] = [];
  if (compiled.assets.length > 0) {
    mkdirSync(join(outDir, "media"), { recursive: true });
  }
  for (const asset of compiled.assets) {
    const file = `media/${basename(asset.targetPath)}`;
    copyFileSync(asset.sourcePath, join(outDir, file));
    media.push(file);
    files.push(file);
  }

  const ordering = quiz.settings.shuffleQuestions ? `\n      <ordering shuffle="true" />` : "";
  const assessmentTest = `<?xml version="1.0" encoding="UTF-8"?>
<assessmentTest xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="${testId}" title="${escapeXml(quiz.title)}">
  <testPart identifier="part-1" navigationMode="linear" submissionMode="individual">
    <assessmentSection identifier="section-1" title="${escapeXml(quiz.title)}" visible="true">${ordering}
${items.map((item) => `      <assessmentItemRef identifier="${item.identifier}" href="items/${item.identifier}.xml" />`).join("\n")}
    </assessmentSection>
  </testPart>
</assessmentTest>
`;
  writeFileSync(join(outDir, "assessment-test.xml"), assessmentTest, "utf8");
  files.push("assessment-test.xml");

  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" identifier="${testId}-qti" version="1.0">
  <metadata>
    <schema>QTI</schema>
    <schemaversion>2.1</schemaversion>
  </metadata>
  <organizations />
  <resources>
    <resource identifier="test-1" type="imsqti_test_xmlv2p1" href="assessment-test.xml">
      <file href="assessment-test.xml" />
${items.map((item) => `      <file href="items/${item.identifier}.xml" />`).join("\n")}
${media.map((file) => `      <file href="${escapeXml(file)}" />`).join("\n")}
    </resource>
  </resources>
</manifest>
`;
  writeFileSync(join(outDir, "imsmanifest.xml"), manifest, "utf8");
  files.push("imsmanifest.xml");

  const idMap: IdMap = {
    test: { [testId]: quiz.id },
    items: Object.fromEntries(
      items.map((item) => [
        item.identifier,
        { question: itemIds.original.get(item.identifier) ?? "", choices: item.choices },
      ]),
    ),
  };
  writeFileSync(join(outDir, "wqf-id-map.json"), `${JSON.stringify(idMap, null, 2)}\n`, "utf8");
  files.push("wqf-id-map.json");

  return { output: outDir, files, issues: compiled.issues };
}
