import { defaultSchema, type Schema } from "hast-util-sanitize";

// Building blocks for the inline-style allowlist below.
const NUMBER = String.raw`\d{1,4}(?:\.\d+)?`;
/** Sizes: non-negative lengths in em/ex/px or percent (KaTeX uses em). */
const SIZE = String.raw`(?:${NUMBER}(?:em|ex|px|%)?)`;
/**
 * Offsets used with `position: relative`: small signed lengths only, so content
 * can be nudged into place but not moved across the page.
 */
const OFFSET = String.raw`(?:-?\d{1,2}(?:\.\d+)?(?:em|ex)?)`;
const COLOR = String.raw`(?:#[0-9a-fA-F]{3,8}|[a-zA-Z]{1,20}|rgba?\([\d.,\s%]{1,40}\))`;
const SIDE = String.raw`(?:-(?:top|right|bottom|left))?`;
/** Shiki emits `--shiki-light: #24292e`, `--shiki-dark-font-style: italic`, ... */
const SHIKI_VALUE = String.raw`[#\w.,%()\s-]{1,40}`;

/**
 * Every declaration KaTeX and Shiki emit, and nothing else: no `position`
 * other than `relative`, no `z-index`, `display`, `transform`, `url()`, etc.,
 * so quiz content cannot overlay or restyle the surrounding page.
 */
const DECLARATION = [
  String.raw`--shiki-[a-z-]{1,30}\s*:\s*${SHIKI_VALUE}`,
  String.raw`(?:color|background-color|border${SIDE}-color)\s*:\s*${COLOR}`,
  String.raw`(?:height|width|min-width|padding-left|border${SIDE}-width)\s*:\s*${SIZE}`,
  String.raw`(?:top|left|bottom|vertical-align|margin${SIDE})\s*:\s*${OFFSET}(?:\s+${OFFSET}){0,3}`,
  String.raw`border${SIDE}-style\s*:\s*(?:solid|dashed|dotted|none)`,
  String.raw`border\s*:\s*${SIZE}\s+(?:solid|dashed|dotted)\s+${COLOR}`,
  String.raw`position\s*:\s*relative`,
].join("|");

/** One or more allowed declarations, `;`-separated. */
const SAFE_STYLE = new RegExp(
  String.raw`^\s*(?:${DECLARATION})\s*(?:;\s*(?:${DECLARATION})\s*)*;?\s*$`,
  "i",
);

/** Lengths and other plain values allowed on KaTeX's SVG attributes. */
const SVG_VALUE = /^[\d.\s%a-zA-Z-]{1,60}$/;
/** Path data: commands and numbers only. */
const SVG_PATH = /^[MmLlHhVvCcSsQqTtAaZz\d\s.,-]{1,20000}$/;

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
    "track",
    // KaTeX draws radicals, wide accents, and stretchy arrows with inline SVG.
    // Only these shapes, with geometry attributes, are allowed.
    "svg",
    "path",
    "line",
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
    // Scroll wrapper added around every table (see tables.ts).
    div: [...(defaultSchema.attributes?.["div"] ?? []), ["className", "wqf-table-scroll"]],
    pre: ["className", "class", ["style", SAFE_STYLE], "tabIndex", "tabindex"],
    code: ["className", "class", ["style", SAFE_STYLE]],
    // ariaLabel: a plain-text name, so math counts in a control's name (see math.ts).
    math: ["xmlns", "display", "ariaLabel", "aria-label"],
    annotation: ["encoding"],
    img: [
      ...(defaultSchema.attributes?.["img"] ?? []),
      "alt",
      "width",
      "height",
      // Responsive images; every candidate is checked by rehypeMediaAssets.
      "srcSet",
      "sizes",
      // Set on remote images by rehypeMediaAssets.
      ["loading", "lazy"],
      ["referrerPolicy", "no-referrer"],
    ],
    audio: ["src", "controls", "preload", "loop"],
    video: ["src", "controls", "poster", "width", "height", "preload", "loop"],
    // srcSet, sizes, and media: <picture> sources (checked by rehypeMediaAssets).
    source: ["src", "type", "srcSet", "sizes", "media"],
    // Captions and subtitles for audio and video (WebVTT files).
    track: [
      "src",
      ["kind", "subtitles", "captions", "descriptions", "chapters"],
      "srcLang",
      "label",
      "default",
    ],
    svg: [
      ["width", SVG_VALUE],
      ["height", SVG_VALUE],
      ["viewBox", SVG_VALUE],
      ["preserveAspectRatio", SVG_VALUE],
      ["style", SAFE_STYLE],
    ],
    path: [["d", SVG_PATH]],
    line: [
      ["x1", SVG_VALUE],
      ["y1", SVG_VALUE],
      ["x2", SVG_VALUE],
      ["y2", SVG_VALUE],
      ["strokeWidth", SVG_VALUE],
    ],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: [...(defaultSchema.protocols?.["href"] ?? []), "http", "https", "mailto"],
    src: [...(defaultSchema.protocols?.["src"] ?? []), "http", "https"],
    poster: ["http", "https"],
  },
};
