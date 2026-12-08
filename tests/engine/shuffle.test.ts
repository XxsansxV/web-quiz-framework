import { describe, expect, it } from "vitest";
import {
  createRng,
  fnv1a,
  mulberry32,
  selectPoolQuestionIds,
  shuffle,
  shuffleMatchingValues,
  shuffleOrderingItems,
  shuffleQuestions,
} from "../../src/engine/shuffle";

describe("seeded PRNG", () => {
  it("is deterministic for the same seed", () => {
    const first = createRng("quiz-1");
    const second = createRng("quiz-1");
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("produces different streams for different seeds", () => {
    expect(createRng("quiz-1")()).not.toBe(createRng("quiz-2")());
  });

  it("stays within [0, 1)", () => {
    const rng = createRng(1234);
    for (let index = 0; index < 200; index += 1) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("hashes strings to 32-bit unsigned integers", () => {
    expect(fnv1a("wqf")).toBeGreaterThanOrEqual(0);
    expect(fnv1a("wqf")).toBeLessThan(2 ** 32);
    expect(fnv1a("wqf")).toBe(fnv1a("wqf"));
    expect(fnv1a("wqf")).not.toBe(fnv1a("wqg"));
  });

  it("derives the same stream from a numeric seed as mulberry32", () => {
    const direct = mulberry32(42);
    const derived = createRng(42);
    expect(direct()).toBe(derived());
  });
});

describe("shuffle", () => {
  const items = ["a", "b", "c", "d", "e"] as const;

  it("returns a permutation without mutating the input", () => {
    const source = [...items];
    const result = shuffle(items, createRng("seed"));
    expect([...result].sort()).toEqual([...items].sort());
    expect(source).toEqual([...items]);
  });

  it("is deterministic for the same seed", () => {
    expect(shuffle(items, createRng("seed"))).toEqual(shuffle(items, createRng("seed")));
  });

  it("changes with the seed", () => {
    expect(shuffle(items, createRng("one"))).not.toEqual(shuffle(items, createRng("two")));
  });

  it("shuffles question and option arrays with the same primitive", () => {
    expect(shuffleQuestions(items, "seed")).toEqual(shuffle(items, createRng("seed")));
  });
});

describe("shuffleOrderingItems", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  const correctOrder = ["a", "b", "c", "d"];

  it("never presents the correct order whenever there are at least 2 items", () => {
    for (let index = 0; index < 300; index += 1) {
      const result = shuffleOrderingItems(items, correctOrder, `seed-${index}`);
      const ids = result.map((item) => item.id);
      expect(ids).not.toEqual(correctOrder);
      expect([...ids].sort()).toEqual([...correctOrder].sort());
    }
  });

  it("leaves a single item untouched", () => {
    expect(shuffleOrderingItems([{ id: "only" }], ["only"], "seed")).toEqual([{ id: "only" }]);
  });
});

describe("shuffleMatchingValues", () => {
  it("contains every right value and distractor exactly once", () => {
    const pairs = [{ right: "one" }, { right: "two" }, { right: "three" }];
    const values = shuffleMatchingValues(pairs, ["extra"], "seed");
    expect([...values].sort()).toEqual(["extra", "one", "three", "two"]);
  });

  it("is deterministic for the same seed", () => {
    const pairs = [{ right: "one" }, { right: "two" }];
    expect(shuffleMatchingValues(pairs, [], "seed")).toEqual(
      shuffleMatchingValues(pairs, [], "seed"),
    );
  });
});

describe("selectPoolQuestionIds", () => {
  const questions = [
    { id: "always" },
    { id: "p1", pool: "p" },
    { id: "p2", pool: "p" },
    { id: "p3", pool: "p" },
    { id: "q1", pool: "q" },
    { id: "q2", pool: "q" },
  ];

  it("always includes non-pool questions and picks k per pool", () => {
    const selected = selectPoolQuestionIds(questions, { p: 2, q: 1 }, "seed");
    expect(selected).toContain("always");
    expect(selected.filter((id) => id.startsWith("p"))).toHaveLength(2);
    expect(selected.filter((id) => id.startsWith("q"))).toHaveLength(1);
  });

  it("is deterministic and changes with the seed", () => {
    expect(selectPoolQuestionIds(questions, { p: 2 }, "one")).toEqual(
      selectPoolQuestionIds(questions, { p: 2 }, "one"),
    );
    expect(selectPoolQuestionIds(questions, { p: 2 }, "one")).not.toEqual(
      selectPoolQuestionIds(questions, { p: 2 }, "two"),
    );
  });

  it("preserves document order", () => {
    const selected = selectPoolQuestionIds(questions, { p: 3, q: 2 }, "seed");
    const indexes = selected.map((id) => questions.findIndex((q) => q.id === id));
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
  });

  it("defaults to one pick per pool and clamps oversized picks", () => {
    expect(
      selectPoolQuestionIds(questions, {}, "seed").filter((id) => id.startsWith("p")),
    ).toHaveLength(1);
    expect(
      selectPoolQuestionIds(questions, { p: 99 }, "seed").filter((id) => id.startsWith("p")),
    ).toHaveLength(3);
  });
});
