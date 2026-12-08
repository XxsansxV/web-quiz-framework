/** A seeded random source returning values in `[0, 1)`. */
export type Rng = () => number;

/** FNV-1a 32-bit hash, used to turn string seeds into numeric PRNG seeds. */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Mulberry32: small, fast, deterministic 32-bit PRNG. */
export function mulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Creates a deterministic RNG from a string or numeric seed. */
export function createRng(seed: string | number): Rng {
  return mulberry32(typeof seed === "string" ? fnv1a(seed) : seed >>> 0);
}

/** Fisher-Yates shuffle driven by the supplied RNG; never mutates the input. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1));
    const current = result[index]!;
    result[index] = result[swapIndex]!;
    result[swapIndex] = current;
  }
  return result;
}

/** Deterministically shuffles question order for a session/attempt seed. */
export function shuffleQuestions<T>(questions: readonly T[], seed: string | number): T[] {
  return shuffle(questions, createRng(seed));
}

/** Deterministically shuffles MCQ options for a session/attempt seed. */
export function shuffleOptions<T>(options: readonly T[], seed: string | number): T[] {
  return shuffle(options, createRng(seed));
}

/**
 * Shuffles ordering items for presentation. Whenever `items.length >= 2` the
 * result is guaranteed not to equal `correctOrder` (docs/SCHEMA.md §4.6).
 */
export function shuffleOrderingItems<T extends { id: string }>(
  items: readonly T[],
  correctOrder: readonly string[],
  seed: string | number,
): T[] {
  const shuffled = shuffle(items, createRng(seed));
  if (shuffled.length < 2) {
    return shuffled;
  }
  const presented = shuffled.map((item) => item.id);
  const matchesSolution =
    presented.length === correctOrder.length &&
    presented.every((id, index) => id === correctOrder[index]);
  if (!matchesSolution) {
    return shuffled;
  }
  // Rotate by one: still a permutation, but guaranteed different from the solution.
  return [...shuffled.slice(1), shuffled[0]!];
}

/**
 * Shuffles the right-side column of a matching question (pair values plus
 * distractors), independently from the left column.
 */
export function shuffleMatchingValues(
  pairs: readonly { right: string }[],
  distractors: readonly string[],
  seed: string | number,
): string[] {
  const values = [...pairs.map((pair) => pair.right), ...distractors];
  return shuffle(values, createRng(seed));
}

export interface PoolMember {
  id: string;
  pool?: string | undefined;
}

/**
 * Selects the questions for one attempt: pool members are sampled `k of n`
 * deterministically from the seed, while questions without a pool are always
 * included. The original document order is preserved.
 */
export function selectPoolQuestionIds(
  questions: readonly PoolMember[],
  picks: Readonly<Record<string, number>>,
  seed: string | number,
): string[] {
  const selected = new Set<string>();
  const groups = new Map<string, string[]>();
  for (const question of questions) {
    if (question.pool === undefined) {
      selected.add(question.id);
    } else {
      const members = groups.get(question.pool) ?? [];
      members.push(question.id);
      groups.set(question.pool, members);
    }
  }
  for (const [pool, members] of groups) {
    const pick = Math.max(1, Math.min(picks[pool] ?? 1, members.length));
    const sample = shuffle(members, createRng(`${String(seed)}:pool:${pool}`)).slice(0, pick);
    for (const id of sample) {
      selected.add(id);
    }
  }
  return questions.filter((question) => selected.has(question.id)).map((question) => question.id);
}
