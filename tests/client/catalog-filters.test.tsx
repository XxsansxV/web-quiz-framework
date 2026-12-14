// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CatalogApp, type CatalogData } from "../../src/client/components/CatalogApp";

const data: CatalogData = {
  title: "School",
  description: "",
  filters: [
    { key: "grade", label: "Grade", values: ["6", "7", "8"] },
    { key: "subject", label: "Subject", values: ["Math", "Physics"] },
  ],
  quizzes: [
    {
      slug: "fractions",
      title: "Fractions",
      description: "",
      tags: [],
      filters: { grade: ["6", "7"], subject: ["Math"] },
      questionCount: 3,
    },
    {
      slug: "forces",
      title: "Forces",
      description: "",
      tags: [],
      filters: { grade: ["8"], subject: ["Physics"] },
      questionCount: 4,
    },
    { slug: "warm-up", title: "Warm-up", description: "", tags: [], questionCount: 1 },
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

function titles(): string[] {
  return [...container.querySelectorAll(".wqf-quiz-card__title")].map(
    (title) => title.textContent ?? "",
  );
}

function select(label: string): HTMLSelectElement {
  const field = [...container.querySelectorAll(".wqf-filter-field")].find(
    (element) => element.querySelector(".wqf-eyebrow")?.textContent === label,
  );
  const element = field?.querySelector("select");
  if (element === null || element === undefined) {
    throw new Error(`No "${label}" filter`);
  }
  return element;
}

async function choose(label: string, value: string): Promise<void> {
  await act(async () => {
    const element = select(label);
    element.value = value;
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("custom catalog filters", () => {
  it("adds a dropdown per filter and narrows the quizzes", async () => {
    await act(async () => {
      render(<CatalogApp data={data} />, container);
    });
    expect([...select("Grade").options].map((option) => option.textContent)).toEqual([
      "All",
      "6",
      "7",
      "8",
    ]);
    expect(titles()).toEqual(["Fractions", "Forces", "Warm-up"]);

    await choose("Grade", "7");
    expect(titles()).toEqual(["Fractions"]);
    await choose("Subject", "Physics");
    expect(titles()).toEqual([]);

    const chips = [...container.querySelectorAll(".wqf-filter-chip")].map((chip) =>
      chip.textContent?.trim(),
    );
    expect(chips).toEqual(["Grade: 7", "Subject: Physics"]);

    // Removing one chip keeps the other filter.
    await act(async () => {
      container.querySelector<HTMLButtonElement>(".wqf-filter-chip")?.click();
    });
    expect(titles()).toEqual(["Forces"]);
    expect(select("Grade").value).toBe("all");
  });

  it("shows the values on cards and finds them in search", async () => {
    await act(async () => {
      render(<CatalogApp data={data} />, container);
    });
    const meta = container.querySelector(".wqf-quiz-card .wqf-meta")?.textContent ?? "";
    expect(meta).toContain("Grade: 6, 7");
    expect(meta).toContain("Subject: Math");

    await act(async () => {
      const search = container.querySelector<HTMLInputElement>('input[type="search"]');
      if (search === null) {
        throw new Error("No search box");
      }
      search.value = "physics";
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(titles()).toEqual(["Forces"]);
  });

  it("leaves the catalog unchanged without custom filters", async () => {
    await act(async () => {
      render(
        <CatalogApp data={{ ...data, filters: undefined, quizzes: data.quizzes.slice(2) }} />,
        container,
      );
    });
    expect(container.querySelectorAll(".wqf-filter-field")).toHaveLength(0);
  });
});
