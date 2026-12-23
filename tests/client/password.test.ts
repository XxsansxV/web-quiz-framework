import { describe, expect, it } from "vitest";
import { createLocalPasswordVerifier } from "../../src/client";
import { QuizSettingsSchema, type CompiledQuiz } from "../../src/schema";

describe("createLocalPasswordVerifier", () => {
  const passwordful_quiz: CompiledQuiz = {
    schemaVersion: "1.0",
    id: "holy-moly-the-quiz",
    slug: "holy-moly-the-quiz",
    title: "Holy Moly The Quiz!!!",
    description: "Holy moly i just found this cool quiz from wqf what is it?",
    tags: [],
    settings: QuizSettingsSchema.parse({
      password: {
        secret: "inabakumori",
      },
    }),
    questions: [
      {
        id: "q1",
        type: "single-choice",
        prompt: "Hello bro",
        points: 69,
        tags: [],
        options: [
          { id: "a", text: "us-A" },
          { id: "b", text: "us-B" },
        ],
        correctOptionId: "a",
      },
    ],
  };

  const passwordless_quiz: CompiledQuiz = {
    schemaVersion: "1.0",
    id: "holy-moly-the-quiz",
    slug: "holy-moly-the-quiz",
    title: "Holy Moly The Quiz!!!",
    description: "Holy moly i just found this cool quiz from wqf what is it?",
    tags: [],
    settings: QuizSettingsSchema.parse({}),
    questions: [
      {
        id: "q1",
        type: "single-choice",
        prompt: "Hello bro",
        points: 69,
        tags: [],
        options: [
          { id: "a", text: "us-A" },
          { id: "b", text: "us-B" },
        ],
        correctOptionId: "a",
      },
    ],
  };

  const passwordVerifier = createLocalPasswordVerifier(passwordful_quiz);

  it("emits a proper PasswordVerifier when the quiz has a password", async () => {
    expect(passwordVerifier.local, "its local is true").toBe(true);
    await expect(
      passwordVerifier.verify("inabakumori"),
      "its verify function returns true with the right candidate",
    ).resolves.toBe(true);
    await expect(
      passwordVerifier.verify("Bye bro"),
      "its verify function returns false with the wrong candidate",
    ).resolves.toBe(false);
  });

  const passwordlessVerifier = createLocalPasswordVerifier(passwordless_quiz);

  it("emits a proper PasswordVerifier when the quiz is passwordless", async () => {
    const cases: ReadonlyArray<readonly [candidate: string]> = [["AYYYYY"], ["bro"], ["admin123"]];
    for (const [candidate] of cases) {
      await expect(
        passwordlessVerifier.verify(candidate),
        `its verify function accepts anything (candidate: ${candidate})`,
      ).resolves.toBe(true);
    }
  });
});
