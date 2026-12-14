import { relative } from "node:path";
import type { ExternalReference } from "../content";
import type { Diagnostic } from "../parsers/diagnostics";
import type { SiteConfig } from "../schema";

/** `false`: no remote files; `true`: any; a list: those origins only. */
export type ExternalResourcesPolicy = SiteConfig["externalResources"];

/** A URL found in a stylesheet, with its 1-based line. */
export interface CssUrl {
  url: string;
  line: number;
}

/** Stylesheet text with the file it came from, for diagnostics. */
export interface CssSource {
  path: string;
  content: string;
}

const REMOTE_URL = /^(?:https?:)?\/\//i;

/** The origin of an absolute http(s) or protocol-relative URL; `undefined` for anything else. */
export function remoteOrigin(url: string): string | undefined {
  const trimmed = url.trim();
  if (!REMOTE_URL.test(trimmed)) {
    return undefined;
  }
  try {
    return new URL(trimmed, "https://localhost").origin;
  } catch {
    return trimmed;
  }
}

export function isOriginAllowed(policy: ExternalResourcesPolicy, origin: string): boolean {
  if (typeof policy === "boolean") {
    return policy;
  }
  return policy.some((allowed) => allowed.replace(/\/$/, "") === origin);
}

function countLines(text: string): number {
  let lines = 0;
  for (const character of text) {
    if (character === "\n") {
      lines += 1;
    }
  }
  return lines;
}

/**
 * Every URL a stylesheet can make the browser fetch: `url(...)` (quoted or
 * not), the string after `@import`, and strings inside `image-set()`.
 * Comments and other strings (such as `content: "url(x)"`) are skipped.
 */
export function cssUrls(css: string): CssUrl[] {
  const urls: CssUrl[] = [];
  const functions: string[] = [];
  let afterImport = false;
  let line = 1;
  let index = 0;

  const readString = (): string => {
    const quote = css[index];
    let value = "";
    index += 1;
    while (index < css.length && css[index] !== quote && css[index] !== "\n") {
      if (css[index] === "\\" && index + 1 < css.length) {
        index += 1;
      }
      value += css[index];
      index += 1;
    }
    index += 1;
    return value;
  };

  while (index < css.length) {
    const character = css[index]!;
    if (character === "\n") {
      line += 1;
      index += 1;
    } else if (css.startsWith("/*", index)) {
      const end = css.indexOf("*/", index + 2);
      const stop = end < 0 ? css.length : end + 2;
      line += countLines(css.slice(index, stop));
      index = stop;
    } else if (character === '"' || character === "'") {
      const startLine = line;
      const value = readString();
      const inImageSet = /(?:^|-)image-set$/.test(functions.at(-1) ?? "");
      if (afterImport || inImageSet) {
        urls.push({ url: value, line: startLine });
      }
      afterImport = false;
    } else if (/[A-Za-z_@-]/.test(character)) {
      const match = /^[\w@-]+/.exec(css.slice(index))!;
      const name = match[0].toLowerCase();
      index += match[0].length;
      if (css[index] === "(") {
        index += 1;
        if (name === "url") {
          while (/\s/.test(css[index] ?? "")) {
            if (css[index] === "\n") line += 1;
            index += 1;
          }
          const startLine = line;
          let value: string;
          if (css[index] === '"' || css[index] === "'") {
            value = readString();
          } else {
            const end = css.indexOf(")", index);
            const stop = end < 0 ? css.length : end;
            value = css.slice(index, stop).trim();
            line += countLines(css.slice(index, stop));
            index = stop;
          }
          urls.push({ url: value, line: startLine });
          // Skip to the closing parenthesis.
          const close = css.indexOf(")", index);
          index = close < 0 ? css.length : close + 1;
          afterImport = false;
        } else {
          functions.push(name);
        }
      } else if (name === "@import") {
        afterImport = true;
      }
    } else {
      if (character === "(") {
        functions.push("");
      } else if (character === ")") {
        functions.pop();
      } else if (character === ";" || character === "{" || character === "}") {
        afterImport = false;
      }
      index += 1;
    }
  }
  return urls;
}

export interface ExternalCheckInput {
  policy: ExternalResourcesPolicy;
  cwd: string;
  configPath: string;
  /** Remote references found in each quiz's content, keyed by the quiz's file. */
  quizzes: readonly { file: string; external: readonly ExternalReference[] }[];
  stylesheets: readonly CssSource[];
  /** Remote font stylesheets from the config. */
  fontStylesheets: readonly string[];
}

/** Every remote URL a build would make pages load, as diagnostics when not allowed. */
export function checkExternalResources(
  input: ExternalCheckInput,
  diagnostics: Diagnostic[],
): string[] {
  const allowed: string[] = [];
  const display = (file: string): string => relative(input.cwd, file) || file;
  const hint = (origin: string): string =>
    `Download the file into the site, or allow it in quiz.config.json with "externalResources": ["${origin}"] (or build with --allow-external-resources).`;

  const check = (url: string, what: string, file: string, line?: number, path?: string): void => {
    const origin = remoteOrigin(url);
    if (origin === undefined) {
      return;
    }
    if (isOriginAllowed(input.policy, origin)) {
      allowed.push(url);
      return;
    }
    diagnostics.push({
      severity: "error",
      code: "E_EXTERNAL_RESOURCE",
      message: `${what} loads "${url}" from another site. ${hint(origin)}`,
      file: display(file),
      ...(line === undefined ? {} : { line }),
      ...(path === undefined ? {} : { path }),
    });
  };

  for (const quiz of input.quizzes) {
    for (const reference of quiz.external) {
      const what =
        reference.attribute === "poster"
          ? "A video poster"
          : reference.attribute === "srcset"
            ? "A responsive image (srcset)"
            : reference.element === "img"
              ? "An image"
              : reference.element === "track"
                ? "A caption track"
                : `An ${reference.element === "source" ? "audio or video source" : reference.element}`;
      check(reference.url, what, quiz.file, undefined, `media:${reference.url}`);
    }
  }
  for (const stylesheet of input.stylesheets) {
    for (const { url, line } of cssUrls(stylesheet.content)) {
      check(url, "This stylesheet", stylesheet.path, line);
    }
  }
  for (const url of input.fontStylesheets) {
    check(url, "A font stylesheet (fonts)", input.configPath, undefined, "fonts");
  }
  return allowed;
}
