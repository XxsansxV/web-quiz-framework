import { describe, expect, it } from "vitest";
import { scheduleCard, studyQueue } from "../../src/client/srs";

const NOW = Date.parse("2026-12-07T12:00:00.000Z");
const DAY = 86_400_000;

describe("scheduleCard", () => {
  it("schedules a new card one day out on good", () => {
    const card = scheduleCard(undefined, "good", NOW);
    expect(card.intervalDays).toBe(1);
    expect(card.dueAt).toBe(NOW + DAY);
    expect(card.reviews).toBe(1);
  });

  it("relearns in ten minutes on again", () => {
    const card = scheduleCard(undefined, "again", NOW);
    expect(card.intervalDays).toBe(0);
    expect(card.dueAt).toBe(NOW + 10 * 60_000);
    expect(card.ease).toBeLessThan(2.5);
  });

  it("grows intervals for easy and clamps ease/interval", () => {
    expect(scheduleCard(undefined, "easy", NOW).intervalDays).toBe(2);
    let card = scheduleCard(undefined, "easy", NOW);
    for (let index = 0; index < 50; index += 1) {
      card = scheduleCard(card, "easy", NOW);
    }
    expect(card.ease).toBeLessThanOrEqual(2.8);
    expect(card.intervalDays).toBeLessThanOrEqual(365);
  });

  it("reduces ease on hard and again", () => {
    const base = scheduleCard(undefined, "good", NOW);
    expect(scheduleCard(base, "hard", NOW).ease).toBeLessThan(base.ease);
    expect(scheduleCard(base, "again", NOW).ease).toBeLessThan(base.ease);
  });
});

describe("studyQueue", () => {
  it("orders due cards first, then unseen, and omits future cards", () => {
    const cards = {
      a: { ease: 2.5, intervalDays: 1, dueAt: NOW - 5000, reviews: 1, lastRating: "good" as const },
      b: { ease: 2.5, intervalDays: 1, dueAt: NOW - 1000, reviews: 1, lastRating: "good" as const },
      c: {
        ease: 2.5,
        intervalDays: 1,
        dueAt: NOW + 999_999,
        reviews: 1,
        lastRating: "good" as const,
      },
    };
    expect(studyQueue(["a", "b", "c", "d"], cards, NOW)).toEqual(["a", "b", "d"]);
  });
});
