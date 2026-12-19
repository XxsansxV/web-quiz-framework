import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fromHtml } from "hast-util-from-html";
import type { ElementContent, Root, RootContent } from "hast";

/** A local media file that the generator must copy into the output directory. */
export interface MediaAsset {
  sourcePath: string;
  targetPath: string;
}

/** A media URL on another site; the generator decides whether it is allowed. */
export interface ExternalReference {
  url: string;
  element: "img" | "audio" | "video" | "source" | "track";
  attribute: "src" | "poster" | "srcset";
}

export interface MediaAssetIssue {
  /** Defaults to `"error"`. */
  severity?: "error" | "warning";
  code: string;
  message: string;
  path?: string;
}

export interface MediaAssetOptions {
  quizSlug: string;
  /** Directory of the quiz source file; relative media resolves against it. */
  sourceDir: string;
  /**
   * Media must resolve inside this directory (the quizzes directory in a
   * build). Anything outside it is rejected so a quiz cannot publish arbitrary
   * files from the build machine.
   */
  assetRoot: string;
  /** URL prefix rewritten into the HTML, relative to the quiz page. */
  mediaUrlBase: string;
  assets: MediaAsset[];
  issues: MediaAssetIssue[];
  /** Collects media URLs that point at other sites. */
  external?: ExternalReference[];
}

type MediaTag = ExternalReference["element"];
/** The single-URL attributes of each media element (`srcset` is handled on its own). */
const MEDIA_ATTRIBUTES: Record<MediaTag, readonly ("src" | "poster")[]> = {
  img: ["src"],
  audio: ["src"],
  video: ["src", "poster"],
  source: ["src"],
  track: ["src"],
};
const isMediaTag = (tag: string): tag is MediaTag => Object.hasOwn(MEDIA_ATTRIBUTES, tag);
/** File types that may be copied into the site as media. */
export const MEDIA_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".avif",
  ".svg",
  ".mp3",
  ".ogg",
  ".oga",
  ".wav",
  ".m4a",
  ".mp4",
  ".m4v",
  ".webm",
  ".ogv",
  ".vtt",
]);
/** Absolute URLs, protocol-relative URLs, and fragments are left untouched. */
const EXTERNAL_URL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;
/** URLs the browser fetches from another site. */
const REMOTE_URL = /^(?:https?:)?\/\//i;
/** File types allowed for a poster image and a caption track. */
const POSTER_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"]);
const TRACK_EXTENSIONS = new Set([".vtt"]);

function splitUrlSuffix(url: string): [path: string, suffix: string] {
  const index = url.search(/[?#]/);
  return index < 0 ? [url, ""] : [url.slice(0, index), url.slice(index)];
}

/** Markdown percent-encodes paths (`my%20image.png`); files on disk are not. */
function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/**
 * True when `path` is `root` itself or somewhere beneath it. Only a leading
 * `..` path segment means "outside": a file named `..notes.jpg` is inside.
 */
export function isInsideDirectory(root: string, path: string): boolean {
  const rel = relative(root, path);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/** Elements that execute script or embed HTML when an SVG is opened as a document. */
const ACTIVE_SVG_TAGS = new Set(["script", "handler", "foreignobject"]);
/** Attributes (parser-normalized, lowercased) whose value is a URL */
const SVG_URL_ATTRIBUTES = new Set(["href", "xlinkhref", "src"]);

function isUnsafeSvgUrl(value: unknown): boolean {
  if (typeof value !== "string") {
    return false;
  }
  // Browsers ignore whitespace/control characters inside a scheme (see tests/content/adversarial.test.ts).
  const compact = [...value]
    .filter((char) => char.charCodeAt(0) > 0x20)
    .join("")
    .toLowerCase();
  return (
    compact.startsWith("javascript:") ||
    compact.startsWith("vbscript:") ||
    compact.startsWith("data:text/html")
  );
}

/** What active content `node` contains, in plain words, or undefined with clean. */
function findActiveSvgContent(node: Root | RootContent | ElementContent): string | undefined {
  if (node.type === "element") {
    const tag = node.tagName.toLowerCase();
    if (ACTIVE_SVG_TAGS.has(tag)) {
      return `a <${node.tagName}> element`;
    }
    for (const [name, value] of Object.entries(node.properties)) {
      const attribute = name.toLowerCase().replace(":", "");
      if (attribute.startsWith("on")) {
        return `an event handler attribute "${name}" on <${node.tagName}>`;
      }
      // <set>/<animate> can rewrite an href (e.g. to a javascript: URL), so check their target values too.
      const animationTarget =
        (tag === "set" || tag.startsWith("animate")) &&
        (attribute === "to" || attribute === "from" || attribute === "values");
      if ((SVG_URL_ATTRIBUTES.has(attribute) || animationTarget) && isUnsafeSvgUrl(value)) {
        return `an unsafe URL in attribute "${name}" on <${node.tagName}>`;
      }
    }
  }
  if ("children" in node) {
    for (const child of node.children) {
      const found = findActiveSvgContent(child);
      if (found !== undefined) {
        return found;
      }
    }
  }
  return undefined;
}

/** why an `.svg` file is unsafe to publish, or undefined when it is clean. */
function svgActiveContentReason(content: string): string | undefined {
  let tree: Root;
  try {
    tree = fromHtml(content, { fragment: true });
  } catch {
    return "it could not be parsed";
  }
  return findActiveSvgContent(tree);
}

type MediaElement = Extract<RootContent, { type: "element" }>;

/**
 * Checks one media URL and returns what the page should use: a rewritten
 * site URL for a local file, the URL itself for a remote file (recorded in
 * `external`) or a fragment, or `undefined` when the file is rejected (the
 * reason is in `issues`).
 */
function resolveMediaUrl(
  element: MediaElement,
  tag: MediaTag,
  attribute: ExternalReference["attribute"],
  src: string,
  options: MediaAssetOptions,
): string | undefined {
  if (REMOTE_URL.test(src.trim())) {
    options.external?.push({ url: src.trim(), element: tag, attribute });
    if (tag === "img") {
      // Do not tell the other site which quiz page the reader is on, and
      // only fetch images the reader scrolls to.
      element.properties["referrerPolicy"] = "no-referrer";
      element.properties["loading"] = "lazy";
    }
    return src;
  }
  if (EXTERNAL_URL.test(src)) {
    return src;
  }

  const [pathPart, suffix] = splitUrlSuffix(src);
  const decoded = decodePath(pathPart);
  if (decoded.startsWith("/") || decoded.startsWith("\\") || isAbsolute(decoded)) {
    options.issues.push({
      code: "E_MEDIA_OUTSIDE_ROOT",
      message: `Media path must be relative to the quiz file: "${src}"`,
      path: `media:${src}`,
    });
    return undefined;
  }
  const absolute = resolve(options.sourceDir, decoded);
  const allowedExtensions =
    tag === "track"
      ? TRACK_EXTENSIONS
      : attribute === "poster"
        ? POSTER_EXTENSIONS
        : MEDIA_EXTENSIONS;
  if (!allowedExtensions.has(extname(absolute).toLowerCase())) {
    options.issues.push({
      code: "E_MEDIA_TYPE",
      message: `Unsupported ${tag === "track" ? "caption" : attribute === "poster" ? "poster" : "media"} file type: "${src}" (allowed: ${[...allowedExtensions].join(", ")})`,
      path: `media:${src}`,
    });
    return undefined;
  }
  if (!isInsideDirectory(options.assetRoot, absolute)) {
    options.issues.push({
      code: "E_MEDIA_OUTSIDE_ROOT",
      message: `Media path "${src}" points outside the quizzes directory (${options.assetRoot})`,
      path: `media:${src}`,
    });
    return undefined;
  }
  if (!existsSync(absolute) || !statSync(absolute).isFile()) {
    options.issues.push({
      code: "E_MEDIA_NOT_FOUND",
      message: `Media asset not found: "${src}" (resolved to ${absolute})`,
      path: `media:${src}`,
    });
    return undefined;
  }
  // Symlinks must not lead outside the root either.
  if (!isInsideDirectory(realpathSync(options.assetRoot), realpathSync(absolute))) {
    options.issues.push({
      code: "E_MEDIA_OUTSIDE_ROOT",
      message: `Media path "${src}" links to a file outside the quizzes directory`,
      path: `media:${src}`,
    });
    return undefined;
  }

  let targetName = basename(
    options.assets.find((asset) => asset.sourcePath === absolute)?.targetPath ?? "",
  );

  if (extname(absolute).toLowerCase() === ".svg") {
    const reason = svgActiveContentReason(readFileSync(absolute, "utf8"));
    if (reason !== undefined) {
      options.issues.push({
        code: "E_MEDIA_UNSAFE_SVG",
        message: `SVG image "${src}" contains active content (${reason}). Remove the script, event handler, or unsafe link from the SVG file.`,
        path: `media:${src}`,
      });
      return undefined;
    }
  }

  if (targetName === "") {
    const hash = createHash("sha256").update(readFileSync(absolute)).digest("hex").slice(0, 8);
    const safeName = basename(absolute).replace(/[^a-zA-Z0-9._-]/g, "-");
    targetName = `${hash}-${safeName}`;
    options.assets.push({
      sourcePath: absolute,
      targetPath: `assets/media/${options.quizSlug}/${targetName}`,
    });
  }

  return `${options.mediaUrlBase}${targetName}${suffix}`;
}

function resolveMediaElement(
  element: MediaElement,
  tag: MediaTag,
  attribute: "src" | "poster",
  options: MediaAssetOptions,
): void {
  const src = element.properties[attribute];
  if (typeof src !== "string" || src === "") {
    return;
  }
  const resolved = resolveMediaUrl(element, tag, attribute, src, options);
  if (resolved !== undefined) {
    element.properties[attribute] = resolved;
  }
}

/**
 * Splits a `srcset` into `url [descriptor]` candidates following the HTML
 * rule: a URL runs to the next whitespace (so it may contain commas), and a
 * comma after the descriptor (outside parentheses) ends the candidate.
 */
export function parseSrcset(text: string): string[] {
  const candidates: string[] = [];
  let index = 0;
  while (index < text.length) {
    while (index < text.length && /[\s,]/.test(text[index]!)) {
      index += 1;
    }
    const urlStart = index;
    while (index < text.length && !/\s/.test(text[index]!)) {
      index += 1;
    }
    let url = text.slice(urlStart, index);
    if (url === "") {
      break;
    }
    // A data: URL keeps its payload after the comma (hast split it there).
    if (/^data:/i.test(url) && url.endsWith(",")) {
      while (index < text.length && /\s/.test(text[index]!)) {
        index += 1;
      }
      const payloadStart = index;
      while (index < text.length && !/\s/.test(text[index]!)) {
        index += 1;
      }
      url += text.slice(payloadStart, index);
    }
    let descriptor = "";
    if (url.endsWith(",")) {
      url = url.replace(/,+$/, "");
    } else {
      const descriptorStart = index;
      let depth = 0;
      while (index < text.length && !(text[index] === "," && depth === 0)) {
        depth += text[index] === "(" ? 1 : text[index] === ")" ? -1 : 0;
        index += 1;
      }
      descriptor = text.slice(descriptorStart, index).trim();
    }
    candidates.push(descriptor === "" ? url : `${url} ${descriptor}`);
  }
  return candidates;
}

/** Only web URLs and relative paths may be image candidates; `data:` and the like are dropped. */
const OTHER_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * `srcset` on an `<img>` or a `<picture>` `<source>`: each candidate
 * (`url [descriptor]`) is checked like a `src`. Local files are copied and
 * rewritten, remote ones go through `externalResources`, and candidates that
 * are rejected or use another scheme are dropped with a warning.
 */
function resolveSrcset(element: MediaElement, tag: MediaTag, options: MediaAssetOptions): void {
  const raw = element.properties["srcSet"];
  // hast has already split srcset on every comma (and trimmed the parts):
  // join it back and parse it the way browsers do.
  const text = Array.isArray(raw) ? raw.map(String).join(", ") : typeof raw === "string" ? raw : "";
  const candidates = parseSrcset(text);
  if (candidates.length === 0) {
    return;
  }
  const kept: string[] = [];
  for (const candidate of candidates) {
    const [url = "", ...descriptor] = candidate.split(/\s+/);
    if ((OTHER_SCHEME.test(url) && !REMOTE_URL.test(url)) || url.startsWith("#")) {
      options.issues.push({
        severity: "warning",
        code: "W_MEDIA_SRCSET_DROPPED",
        message: `Dropped the srcset candidate "${url}": only web URLs and files in the quiz folder are allowed`,
        path: `media:${url}`,
      });
      continue;
    }
    const issuesBefore = options.issues.length;
    const resolved = resolveMediaUrl(element, tag, "srcset", url, options);
    if (resolved === undefined) {
      continue;
    }
    if (options.issues.length > issuesBefore) {
      continue;
    }
    kept.push([resolved, ...descriptor].join(" "));
  }
  if (kept.length === 0) {
    delete element.properties["srcSet"];
  } else {
    element.properties["srcSet"] = kept.join(", ");
  }
}

function visit(node: Root | RootContent, options: MediaAssetOptions): void {
  if (node.type === "element" && isMediaTag(node.tagName)) {
    for (const attribute of MEDIA_ATTRIBUTES[node.tagName]) {
      resolveMediaElement(node, node.tagName, attribute, options);
    }
    if (node.tagName === "img" || node.tagName === "source") {
      resolveSrcset(node, node.tagName, options);
    }
  }
  if ("children" in node) {
    for (const child of node.children) {
      visit(child, options);
    }
  }
}

/**
 * Rehype plugin: discovers relative media references (`src`, `srcset`, and a
 * video's `poster`), validates that the files exist, records copy operations, and
 * rewrites them to hashed site-relative URLs. Remote URLs are collected in
 * `external` and left as they are. Runs before sanitization so the final tree
 * is still sanitized.
 */
export function rehypeMediaAssets(options: MediaAssetOptions) {
  return (tree: Root): void => {
    visit(tree, options);
  };
}
