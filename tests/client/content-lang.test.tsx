// @vitest-environment happy-dom
import type { JSX } from "preact";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CatalogApp } from "../../src/client/components/CatalogApp";
import { QuizApp } from "../../src/client/components/QuizApp";
import { SharedResultView } from "../../src/client/components/SharedResultView";
import { contentLangAttributes } from "../../src/client/content-lang";
import { QuizSettingsSchema, type CompiledQuiz } from "../../src/schema";

const quiz: CompiledQuiz = {
  schemaVersion: "1.0",
  id: "arabic-quiz",
  slug: "arabic-quiz",
  title: "اختبار",
  description: "",
  lang: "ar",
  tags: [],
  settings: QuizSettingsSchema.parse({}),
  questions: [
    {
      id: "q1",
      type: "short-answer",
      title: "العاصمة",
      prompt: "<p>ما عاصمة مصر؟</p>",
      points: 1,
      tags: [],
      acceptedAnswers: ["القاهرة"],
      caseSensitive: false,
      trimWhitespace: true,
      normalizeWhitespace: true,
    },
  ],
};

let container: HTMLDivElement;

beforeEach(() => {
  localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(async () => {
  await act(async () => {
    render(null, container);
  });
  container.remove();
});

async function mount(element: JSX.Element): Promise<void> {
  await act(async () => {
    render(element, container);
  });
}

function langOf(element: Element | null): [string | null, string | null] {
  return [element?.getAttribute("lang") ?? null, element?.getAttribute("dir") ?? null];
}

describe("quiz lang", () => {
  it("derives the direction from the language", () => {
    expect(contentLangAttributes("ar")).toEqual({ lang: "ar", dir: "rtl" });
    expect(contentLangAttributes("en-GB")).toEqual({ lang: "en-GB", dir: "ltr" });
    expect(contentLangAttributes(undefined)).toEqual({});
  });

  it("marks the quiz's text, and leaves the interface text to the page", async () => {
    await mount(<QuizApp quiz={quiz} />);
    expect(langOf(container.querySelector(".wqf-topbar__title"))).toEqual(["ar", "rtl"]);
    const questionTitle = container.querySelector(".wqf-question-card__title span");
    expect(questionTitle?.textContent).toBe("العاصمة");
    expect(langOf(questionTitle)).toEqual(["ar", "rtl"]);
    expect(langOf(container.querySelector(".wqf-rich"))).toEqual(["ar", "rtl"]);
    expect(langOf(container.querySelector(".wqf-text-input"))).toEqual(["ar", "rtl"]);
    const buttons = [...container.querySelectorAll("button")];
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      expect(button.closest("[lang]")).toBeNull();
    }
  });

  it("adds nothing when the quiz sets no lang", async () => {
    const { lang: _lang, ...withoutLang } = quiz;
    await mount(<QuizApp quiz={withoutLang} />);
    expect(container.querySelector("[lang], [dir]")).toBeNull();
  });

  it("marks quiz titles on catalog cards and shared results", async () => {
    await mount(
      <CatalogApp
        data={{
          title: "Catalog",
          description: "",
          quizzes: [
            {
              slug: "arabic-quiz",
              title: "اختبار",
              description: "وصف",
              lang: "ar",
              tags: [],
              questionCount: 1,
            },
            { slug: "plain", title: "Plain", description: "", tags: [], questionCount: 1 },
          ],
        }}
      />,
    );
    const titles = container.querySelectorAll(".wqf-quiz-card__title");
    expect(langOf(titles[0] ?? null)).toEqual(["ar", "rtl"]);
    expect(langOf(container.querySelector(".wqf-quiz-card__description"))).toEqual(["ar", "rtl"]);
    expect(langOf(titles[1] ?? null)).toEqual([null, null]);

    await mount(
      <SharedResultView
        quiz={quiz}
        result={{
          v: 1,
          quiz: "arabic-quiz",
          title: "اختبار",
          score: 1,
          maxScore: 1,
          percentage: 100,
          passed: true,
          results: [{ id: "q1", status: "correct", points: 1, max: 1 }],
        }}
      />,
    );
    expect(langOf(container.querySelector(".wqf-topbar__title"))).toEqual(["ar", "rtl"]);
    expect(container.querySelector("th span")?.textContent).toBe("العاصمة");
    expect(langOf(container.querySelector("th span"))).toEqual(["ar", "rtl"]);
  });
});
