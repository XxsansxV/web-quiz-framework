import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  generateConfigJsonSchema,
  generateQuizJsonSchema,
} from "../../src/schema/export-json-schema";

describe("schemas/config.schema.json", () => {
  it("matches the committed JSON Schema generated from the Zod source", () => {
    const committed = readFileSync(
      new URL("../../schemas/config.schema.json", import.meta.url),
      "utf8",
    );
    expect(JSON.parse(generateConfigJsonSchema())).toEqual(JSON.parse(committed));
  });
});

describe("schemas/quiz.schema.json", () => {
  it("matches the committed JSON Schema generated from the Zod source", () => {
    const committed = readFileSync(
      new URL("../../schemas/quiz.schema.json", import.meta.url),
      "utf8",
    );
    expect(JSON.parse(generateQuizJsonSchema())).toEqual(JSON.parse(committed));
  });

  it("describes every question variant", () => {
    const schema = JSON.parse(generateQuizJsonSchema()) as {
      properties: {
        questions: { items: { oneOf: { properties: { type: { const: string } } }[] } };
      };
    };
    const types = schema.properties.questions.items.oneOf.map(
      (variant) => variant.properties.type.const,
    );
    expect(types.sort()).toEqual([
      "cloze",
      "long-answer",
      "matching",
      "multi-select",
      "ordering",
      "short-answer",
      "single-choice",
      "terminal-output",
      "true-false",
    ]);
  });
});
