import type { Element, ElementContent, Root, RootContent } from "hast";
import { fromHtml } from "hast-util-from-html";
import { toHtml } from "hast-util-to-html";

/**
 * Elements QTI 2.1 allows in an item body (its XHTML subset), with the
 * attributes kept on each. Anything else is unwrapped (its content is kept)
 * unless it is listed in `DROPPED_ELEMENTS`.
 */
const QTI_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  a: ["href"],
  img: ["src", "alt", "width", "height"],
  object: ["data", "type", "width", "height"],
  td: ["rowSpan", "colSpan", "align"],
  th: ["rowSpan", "colSpan", "align", "scope"],
  blockquote: [],
  q: [],
  ...Object.fromEntries(
    [
      "abbr",
      "address",
      "b",
      "big",
      "br",
      "caption",
      "cite",
      "code",
      "col",
      "colgroup",
      "dd",
      "dfn",
      "div",
      "dl",
      "dt",
      "em",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "hr",
      "i",
      "kbd",
      "li",
      "ol",
      "p",
      "pre",
      "samp",
      "small",
      "span",
      "strong",
      "sub",
      "sup",
      "table",
      "tbody",
      "tfoot",
      "thead",
      "tr",
      "tt",
      "ul",
      "var",
    ].map((name) => [name, []]),
  ),
};

/** Removed with their content: interactive or visual-only markup. */
const DROPPED_ELEMENTS = new Set(["input", "svg", "script", "style", "track", "button"]);

/** Block containers QTI lacks, kept as `<div>` so their content stays a block. */
const BLOCK_AS_DIV = new Set([
  "details",
  "summary",
  "figure",
  "figcaption",
  "section",
  "article",
  "aside",
]);

const MATHML_NAMESPACE = "http://www.w3.org/1998/Math/MathML";

const MEDIA_TYPES: Readonly<Record<string, string>> = {
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  ogv: "video/ogg",
};

export interface QtiXhtmlOptions {
  /**
   * Called for each cloze blank placeholder; returns the element to put in its
   * place (a QTI `textEntryInteraction`).
   */
  blank?: (id: string) => Element;
}

function classList(element: Element): string[] {
  const value = element.properties["className"];
  return Array.isArray(value) ? value.map(String) : [];
}

function mediaObject(element: Element): Element | undefined {
  const source =
    element.properties["src"] ??
    element.children.find(
      (child): child is Element => child.type === "element" && child.tagName === "source",
    )?.properties["src"];
  if (typeof source !== "string") {
    return undefined;
  }
  const extension = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(source)?.[1]?.toLowerCase() ?? "";
  return {
    type: "element",
    tagName: "object",
    properties: {
      data: source,
      type: MEDIA_TYPES[extension] ?? "application/octet-stream",
    },
    children: [{ type: "text", value: source }],
  };
}

function convertChildren(
  children: readonly (RootContent | ElementContent)[],
  options: QtiXhtmlOptions,
): ElementContent[] {
  return children.flatMap((child) => convertNode(child, options));
}

function convertNode(
  node: RootContent | ElementContent,
  options: QtiXhtmlOptions,
): ElementContent[] {
  if (node.type === "text") {
    return [node];
  }
  if (node.type !== "element") {
    return [];
  }
  const blank = node.properties["dataWqfBlank"];
  if (typeof blank === "string" && options.blank !== undefined) {
    return [options.blank(blank)];
  }
  if (DROPPED_ELEMENTS.has(node.tagName) || classList(node).includes("katex-html")) {
    return [];
  }
  if (node.tagName === "math") {
    // KaTeX's MathML is kept as is (QTI 2.1 allows MathML); its visual HTML
    // twin needs KaTeX's stylesheet and is dropped above.
    return [{ ...node, properties: { xmlns: MATHML_NAMESPACE } }];
  }
  if (node.tagName === "audio" || node.tagName === "video") {
    const media = mediaObject(node);
    return media === undefined ? [] : [media];
  }
  if (BLOCK_AS_DIV.has(node.tagName)) {
    return [
      {
        type: "element",
        tagName: "div",
        properties: {},
        children: convertChildren(node.children, options),
      },
    ];
  }
  const allowed = QTI_ATTRIBUTES[node.tagName];
  if (allowed === undefined) {
    return convertChildren(node.children, options);
  }
  const properties: Element["properties"] = {};
  for (const name of allowed) {
    const value = node.properties[name];
    if (value !== undefined && value !== null) {
      properties[name] = value;
    }
  }
  return [
    {
      type: "element",
      tagName: node.tagName,
      properties,
      children: convertChildren(node.children, options),
    },
  ];
}

/**
 * Converts compiled (already sanitized) quiz HTML into well-formed XHTML that
 * QTI 2.1 item bodies accept: unsupported elements are unwrapped, styling and
 * `data-*` attributes are removed, KaTeX keeps only its MathML, and audio or
 * video becomes `<object>`.
 */
export function toQtiXhtml(html: string, options: QtiXhtmlOptions = {}): string {
  const tree = fromHtml(html, { fragment: true });
  const root: Root = { type: "root", children: convertChildren(tree.children, options) };
  return toHtml(root, {
    closeSelfClosing: true,
    closeEmptyElements: true,
    tightSelfClosing: false,
    characterReferences: { useNamedReferences: false, useShortestReferences: false },
  });
}
