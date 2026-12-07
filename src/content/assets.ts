import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import type { Root, RootContent } from "hast";

/** A local media file that the generator must copy into the output directory. */
export interface MediaAsset {
  sourcePath: string;
  targetPath: string;
}

export interface MediaAssetIssue {
  code: string;
  message: string;
  path?: string;
}

export interface MediaAssetOptions {
  quizSlug: string;
  /** Directory of the quiz source file; relative media resolves against it. */
  sourceDir: string;
  /** URL prefix rewritten into the HTML, relative to the quiz page. */
  mediaUrlBase: string;
  assets: MediaAsset[];
  issues: MediaAssetIssue[];
}

const MEDIA_TAGS = new Set(["img", "audio", "video", "source"]);
/** Absolute URLs, protocol-relative URLs, and fragments are left untouched. */
const EXTERNAL_URL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

function splitUrlSuffix(url: string): [path: string, suffix: string] {
  const index = url.search(/[?#]/);
  return index < 0 ? [url, ""] : [url.slice(0, index), url.slice(index)];
}

function resolveMediaElement(
  element: Extract<RootContent, { type: "element" }>,
  options: MediaAssetOptions,
): void {
  const src = element.properties?.["src"];
  if (typeof src !== "string" || src === "" || EXTERNAL_URL.test(src)) {
    return;
  }

  const [pathPart, suffix] = splitUrlSuffix(src);
  const absolute = resolve(options.sourceDir, pathPart);
  if (!existsSync(absolute) || !statSync(absolute).isFile()) {
    options.issues.push({
      code: "E_MEDIA_NOT_FOUND",
      message: `Media asset not found: "${src}" (resolved to ${absolute})`,
      path: `media:${src}`,
    });
    return;
  }

  let targetName = basename(
    options.assets.find((asset) => asset.sourcePath === absolute)?.targetPath ?? "",
  );
  if (targetName === "") {
    const hash = createHash("sha256").update(readFileSync(absolute)).digest("hex").slice(0, 8);
    const safeName = basename(absolute).replace(/[^a-zA-Z0-9._-]/g, "-");
    targetName = `${hash}-${safeName}`;
    options.assets.push({
      sourcePath: absolute,
      targetPath: `assets/media/${options.quizSlug}/${targetName}`,
    });
  }

  element.properties["src"] = `${options.mediaUrlBase}${targetName}${suffix}`;
}

function visit(node: Root | RootContent, options: MediaAssetOptions): void {
  if (node.type === "element" && MEDIA_TAGS.has(node.tagName)) {
    resolveMediaElement(node, options);
  }
  if ("children" in node) {
    for (const child of node.children) {
      visit(child, options);
    }
  }
}

/**
 * Rehype plugin: discovers relative media references, validates that the files
 * exist, records copy operations, and rewrites `src` to hashed site-relative
 * URLs. Runs before sanitization so the final tree is still sanitized.
 */
export function rehypeMediaAssets(options: MediaAssetOptions) {
  return (tree: Root): void => {
    visit(tree, options);
  };
}
