/** Learner rating after flipping a flashcard. */
export type SrsRating = "again" | "hard" | "good" | "easy";

/** Spaced-repetition state for one question. */
export interface SrsCardState {
  ease: number;
  intervalDays: number;
  /** Epoch milliseconds when the card is next due. */
  dueAt: number;
  reviews: number;
  lastRating: SrsRating;
}

const DAY_MS = 86_400_000;
const MIN_EASE = 1.3;
const MAX_EASE = 2.8;
const MAX_INTERVAL_DAYS = 365;

/** SM-2-inspired scheduling: `again` relearns in 10 minutes, others grow the interval. */
export function scheduleCard(
  previous: SrsCardState | undefined,
  rating: SrsRating,
  now: number,
): SrsCardState {
  const base = previous ?? {
    ease: 2.5,
    intervalDays: 0,
    dueAt: now,
    reviews: 0,
    lastRating: "good" as SrsRating,
  };
  let ease = base.ease;
  let interval = base.intervalDays;

  switch (rating) {
    case "again":
      ease = Math.max(MIN_EASE, ease - 0.2);
      interval = 0;
      break;
    case "hard":
      ease = Math.max(MIN_EASE, ease - 0.15);
      interval = interval === 0 ? 1 : interval * 1.2;
      break;
    case "good":
      interval = interval === 0 ? 1 : interval * ease;
      break;
    case "easy":
      ease = Math.min(MAX_EASE, ease + 0.15);
      interval = interval === 0 ? 2 : interval * ease * 1.3;
      break;
  }

  interval = Math.min(MAX_INTERVAL_DAYS, Math.round(interval * 10) / 10);
  return {
    ease: Math.round(ease * 100) / 100,
    intervalDays: interval,
    dueAt: rating === "again" ? now + 10 * 60_000 : now + interval * DAY_MS,
    reviews: base.reviews + 1,
    lastRating: rating,
  };
}

/** Due cards (earliest first) followed by unseen cards. */
export function studyQueue(
  questionIds: readonly string[],
  cards: Readonly<Record<string, SrsCardState | undefined>>,
  now: number,
): string[] {
  const due: { id: string; dueAt: number }[] = [];
  const fresh: string[] = [];
  for (const id of questionIds) {
    const card = cards[id];
    if (card === undefined) {
      fresh.push(id);
    } else if (card.dueAt <= now) {
      due.push({ id, dueAt: card.dueAt });
    }
  }
  due.sort((a, b) => a.dueAt - b.dueAt);
  return [...due.map((entry) => entry.id), ...fresh];
}
