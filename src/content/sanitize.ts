import { defaultSchema, type Schema } from "hast-util-sanitize";

/**
 * CSS declarations allowed in `style` attributes. KaTeX emits layout styles and
 * Shiki emits color variables, so the value grammar is restricted to plain
 * declarations and rejects `url()`, `expression()`, `@import`, and
 * `javascript:` payloads.
 */
const SAFE_STYLE =
  /^(?!.*(?:url\s*\(|expression\s*\(|@import|javascript:))(?:\s*(?:--?)?[a-zA-Z][\w-]*\s*:\s*[^;:<>{}"'\\]+\s*;?)+\s*$/i;

/** MathML elements emitted by KaTeX's accessibility layer. */
const MATHML_TAGS = [
  "math",
  "semantics",
  "annotation",
  "annotation-xml",
  "mrow",
  "mi",
  "mn",
  "mo",
  "mtext",
  "mspace",
  "mfrac",
  "msqrt",
  "mroot",
  "mstyle",
  "merror",
  "mpadded",
  "mphantom",
  "menclose",
  "mtable",
  "mtr",
  "mtd",
  "mlabeledtr",
  "munder",
  "mover",
  "munderover",
  "msub",
  "msup",
  "msubsup",
  "mmultiscripts",
  "mprescripts",
  "none",
  "mglyph",
  "ms",
] as const;

/**
 * Strict HTML allowlist: preserves KaTeX (HTML + MathML), Shiki highlighting,
 * GFM tables, and safe media while stripping scripts, event handlers, unsafe
 * URLs, forms, iframes, and arbitrary attributes (docs/ARCHITECTURE.md §6).
 */
export const wqfSanitizeSchema: Schema = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    ...MATHML_TAGS,
    "figure",
    "figcaption",
    "audio",
    "video",
  ],
  attributes: {
    ...defaultSchema.attributes,
    // KaTeX emits camelCase HAST properties; Shiki/raw HTML emit literal
    // attribute names (`class`, `tabindex`), so both spellings are allowed.
    span: [
      "className",
      "class",
      // Cloze blank placeholders (see compiler.ts).
      "dataWqfBlank",
      ["style", SAFE_STYLE],
      ["ariaHidden", "true"],
      ["aria-hidden", "true"],
    ],
    pre: ["className", "class", ["style", SAFE_STYLE], "tabIndex", "tabindex"],
    code: ["className", "class", ["style", SAFE_STYLE]],
    math: ["xmlns", "display"],
    annotation: ["encoding"],
    img: [...(defaultSchema.attributes?.["img"] ?? []), "alt", "width", "height"],
    audio: ["src", "controls", "preload", "loop"],
    video: ["src", "controls", "poster", "width", "height", "preload", "loop"],
    source: ["src", "type"],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: [...(defaultSchema.protocols?.["href"] ?? []), "http", "https", "mailto"],
    src: [...(defaultSchema.protocols?.["src"] ?? []), "http", "https"],
  },
};
