import type { Element, ElementContent, Root } from "hast";

/** MathML elements whose text reads correctly on its own ("1,000", "x = 2"). */
const FLAT_MATHML = new Set(["semantics", "mrow", "mn", "mi", "mo", "mtext", "mspace"]);

function textOf(node: ElementContent): string {
  if (node.type === "text") {
    return node.value;
  }
  return node.type === "element" ? node.children.map(textOf).join("") : "";
}

function isFlat(node: Element): boolean {
  return node.children.every(
    (child) => child.type !== "element" || (FLAT_MATHML.has(child.tagName) && isFlat(child)),
  );
}

/**
 * A plain-text name for a KaTeX `<math>` element: its MathML text when the
 * formula is flat (numbers, names, operators), otherwise its TeX source,
 * which keeps structure such as `x^2` or `\frac{a}{b}` that the bare text
 * would lose.
 */
export function mathLabel(math: Element): string {
  const semantics = math.children.find(
    (child): child is Element => child.type === "element" && child.tagName === "semantics",
  );
  const presentation = semantics?.children.find(
    (child): child is Element => child.type === "element" && child.tagName !== "annotation",
  );
  const annotation = semantics?.children.find(
    (child): child is Element => child.type === "element" && child.tagName === "annotation",
  );
  const label =
    presentation !== undefined && isFlat(presentation)
      ? textOf(presentation)
      : annotation !== undefined
        ? textOf(annotation)
        : textOf(math);
  return label.replace(/\s+/g, " ").trim();
}

function labelMath(node: Root | Element): void {
  for (const child of node.children) {
    if (child.type !== "element") {
      continue;
    }
    if (child.tagName === "math") {
      const label = mathLabel(child);
      if (label !== "" && child.properties["ariaLabel"] === undefined) {
        child.properties["ariaLabel"] = label;
      }
      continue;
    }
    labelMath(child);
  }
}

/**
 * Rehype plugin: gives every `<math>` an `aria-label`. Browsers leave MathML
 * out of a control's name computed from its content, so options that differ
 * only in math ("About $20$ m", "About $200$ m") would all be named "About m".
 */
export function rehypeMathLabels() {
  return (tree: Root): void => {
    labelMath(tree);
  };
}
