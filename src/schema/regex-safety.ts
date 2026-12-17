/**
 * Static checks that keep an author's `regexPattern` from freezing a learner's
 * browser. JavaScript regexes backtrack, so a pattern such as `^(a+)+$` takes
 * exponential time on `aaaaaaaaaaaaaaaaaaaaaaaaaaaa!`. This is not a proof of
 * safety: it rejects the shapes that cause the blow-ups and caps the rest, and
 * the grader also caps the input length (`MAX_REGEX_INPUT_LENGTH`).
 *
 * Pure and Zod-free, but only the schema imports it: the browser never needs it.
 */

/** Longest `regexPattern` accepted. */
export const MAX_REGEX_PATTERN_LENGTH = 200;

/** Most unbounded repeats (`*`, `+`, `{n,}`) in one pattern: `.*a.*b.*c` is already cubic. */
export const MAX_UNBOUNDED_REPEATS = 3;

/** Largest count in `{n}`, `{n,}` or `{n,m}`. */
export const MAX_REPEAT_COUNT = 100;

interface Group {
  /** A quantifier other than a fixed `{n}` occurs inside it. */
  variable: boolean;
  alternation: boolean;
}

interface Quantifier {
  /** Index just past the quantifier (and its lazy `?`). */
  end: number;
  unbounded: boolean;
  /** Can match more than one repetition. */
  repeats: boolean;
  /** Matches a different number of times depending on input. */
  variable: boolean;
  tooLarge: boolean;
}

function readQuantifier(source: string, start: number): Quantifier | undefined {
  const char = source[start];
  let end = start + 1;
  let quantifier: Omit<Quantifier, "end">;
  if (char === "*" || char === "+") {
    quantifier = { unbounded: true, repeats: true, variable: true, tooLarge: false };
  } else if (char === "?") {
    quantifier = { unbounded: false, repeats: false, variable: true, tooLarge: false };
  } else if (char === "{") {
    const match = /^\{(\d{1,6})(?:(,)(\d{0,6}))?\}/.exec(source.slice(start, start + 16));
    if (match === null) {
      return undefined; // A literal `{`.
    }
    end = start + match[0].length;
    const min = Number(match[1]);
    const ranged = match[2] !== undefined;
    const max = !ranged ? min : match[3] === "" ? Number.POSITIVE_INFINITY : Number(match[3]);
    quantifier = {
      unbounded: max === Number.POSITIVE_INFINITY,
      repeats: max > 1,
      variable: max !== min,
      tooLarge: min > MAX_REPEAT_COUNT || (Number.isFinite(max) && max > MAX_REPEAT_COUNT),
    };
  } else {
    return undefined;
  }
  if (source[end] === "?") {
    end += 1; // Lazy.
  }
  return { ...quantifier, end };
}

/**
 * Why `pattern` is too risky to run on learner input, or `undefined` when it
 * passes. Syntax errors are not reported here: `new RegExp` covers those.
 */
export function unsafeRegexReason(pattern: string): string | undefined {
  if (pattern.length > MAX_REGEX_PATTERN_LENGTH) {
    return `it is longer than ${MAX_REGEX_PATTERN_LENGTH} characters`;
  }
  const stack: Group[] = [];
  let unbounded = 0;
  let i = 0;
  while (i < pattern.length) {
    const char = pattern[i] as string;
    let closed: Group | undefined;
    if (char === "\\") {
      const next = pattern[i + 1] ?? "";
      if (/[1-9]/.test(next) || (next === "k" && pattern[i + 2] === "<")) {
        return "it uses a backreference";
      }
      i += 2;
    } else if (char === "[") {
      i += 1;
      while (i < pattern.length && pattern[i] !== "]") {
        i += pattern[i] === "\\" ? 2 : 1;
      }
      i += 1;
    } else if (char === "(") {
      stack.push({ variable: false, alternation: false });
      i += 1;
      if (pattern[i] === "?") {
        // Skip the marker, not the body: `(?:`, `(?=`, `(?!`, `(?<=`, `(?<!`, `(?<name>`.
        const marker = pattern.slice(i, i + 3);
        if (marker === "?<=" || marker === "?<!") {
          i += 3;
        } else if (marker.startsWith("?<")) {
          const close = pattern.indexOf(">", i);
          i = close === -1 ? pattern.length : close + 1;
        } else {
          i += 2;
        }
      }
      continue;
    } else if (char === ")") {
      closed = stack.pop();
      const parent = stack[stack.length - 1];
      if (closed !== undefined && parent !== undefined) {
        parent.variable ||= closed.variable;
        parent.alternation ||= closed.alternation;
      }
      i += 1;
    } else if (char === "|") {
      const group = stack[stack.length - 1];
      if (group !== undefined) {
        group.alternation = true;
      }
      i += 1;
      continue;
    } else {
      i += 1;
    }

    const quantifier = readQuantifier(pattern, i);
    if (quantifier === undefined) {
      continue;
    }
    if (quantifier.tooLarge) {
      return `a repeat count is larger than ${MAX_REPEAT_COUNT}`;
    }
    if (closed !== undefined && quantifier.repeats && (closed.variable || closed.alternation)) {
      return closed.variable
        ? "it repeats a group that already contains a repeat, such as (a+)+"
        : "it repeats a group that contains alternatives, such as (a|aa)+";
    }
    if (quantifier.unbounded) {
      unbounded += 1;
      if (unbounded > MAX_UNBOUNDED_REPEATS) {
        return `it has more than ${MAX_UNBOUNDED_REPEATS} unbounded repeats (*, +, {n,})`;
      }
    }
    if (quantifier.variable) {
      for (const group of stack) {
        group.variable = true;
      }
    }
    i = quantifier.end;
  }
  return undefined;
}
