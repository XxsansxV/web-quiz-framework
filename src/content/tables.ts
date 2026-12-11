import type { Element, Root, RootContent } from "hast";

/** Class of the scroll container that wraps every compiled table. */
export const TABLE_SCROLL_CLASS = "wqf-table-scroll";

function isTable(node: RootContent): node is Element {
  return node.type === "element" && node.tagName === "table";
}

function wrapTables(parent: Root | Element): void {
  parent.children = parent.children.map((child) => {
    if (child.type !== "element") {
      return child;
    }
    if (isTable(child)) {
      // The table keeps `display: table` (and its table semantics for screen
      // readers); the wrapper scrolls wide tables horizontally.
      return {
        type: "element",
        tagName: "div",
        properties: { className: [TABLE_SCROLL_CLASS] },
        children: [child],
      } satisfies Element;
    }
    wrapTables(child);
    return child;
  });
}

/** Rehype plugin: wraps each `<table>` in `<div class="wqf-table-scroll">`. */
export function rehypeTableScroll() {
  return (tree: Root): void => {
    wrapTables(tree);
  };
}
