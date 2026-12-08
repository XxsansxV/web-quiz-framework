import { describe, expect, it } from "vitest";
import { importQuiz, parseCsvRows } from "../../src/parsers/import";

describe("parseCsvRows", () => {
  it("handles quotes, escaped quotes, and embedded newlines", () => {
    expect(parseCsvRows('a,"b,c"\n"d""e",f\n')).toEqual([
      ["a", "b,c"],
      ['d"e', "f"],
    ]);
  });
});

describe("importQuiz", () => {
  it("imports CSV with a header row", () => {
    const quiz = importQuiz("prompt,answer\nWhat is 2+2?,4\nCapital of France?,Paris\n", "csv", {
      sourceName: "math.csv",
    });
    expect(quiz.id).toBe("math");
    expect(quiz.title).toBe("Math");
    expect(quiz.questions).toHaveLength(2);
    expect(quiz.questions[0]).toMatchObject({
      type: "short-answer",
      prompt: "What is 2+2?",
      acceptedAnswers: ["4"],
    });
  });

  it("imports an Anki text export, strips HTML, and skips metadata", () => {
    const source =
      "#separator:tab\n#html:true\nWhat is <b>2+2</b>?<br>Think.\t4\nCapital?\tParis|Lutèce\n";
    const quiz = importQuiz(source, "anki", { title: "Anki Cards", id: "anki-cards" });
    expect(quiz.title).toBe("Anki Cards");
    expect(quiz.questions).toHaveLength(2);
    expect(quiz.questions[0]?.prompt).toContain("What is 2+2?");
    const second = quiz.questions[1];
    expect(second?.type).toBe("short-answer");
    if (second?.type === "short-answer") {
      expect(second.acceptedAnswers).toEqual(["Paris", "Lutèce"]);
    }
  });

  it("derives ids and titles from the source name", () => {
    const quiz = importQuiz("Q,A\n", "csv", { sourceName: "My Cards.csv" });
    expect(quiz.id).toBe("my-cards");
    expect(quiz.title).toBe("My Cards");
  });

  it("rejects input without usable rows", () => {
    expect(() => importQuiz("", "csv")).toThrow("No question rows");
    expect(() => importQuiz("only-prompt\n", "csv")).toThrow("No usable question rows");
  });
});
