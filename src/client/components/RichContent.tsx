import type { JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { useTranslate } from "../i18n";

export interface RichContentProps {
  /** Sanitized HTML produced at build time by `src/content/`. */
  html: string;
  class?: string;
}

/** Plain-text version of compiled HTML (for `aria-label`s and `<option>`s). */
export function htmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Renders pre-sanitized HTML and enhances code blocks with a copy button.
 * Never accepts unsanitized input: compilation + sanitization happen at build time.
 */
export function RichContent({ html, class: className }: RichContentProps): JSX.Element {
  const t = useTranslate();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (root === null) {
      return;
    }
    const buttons: HTMLButtonElement[] = [];
    for (const pre of root.querySelectorAll("pre")) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "wqf-copy-button";
      button.setAttribute("aria-label", t("code.copyCode"));
      button.textContent = t("code.copy");
      button.addEventListener("click", () => {
        const clipboard = (navigator as Navigator & { clipboard?: Clipboard }).clipboard;
        const code = pre.querySelector("code")?.textContent ?? pre.textContent ?? "";
        if (clipboard === undefined) {
          return;
        }
        void clipboard.writeText(code).then(
          () => {
            button.textContent = t("code.copied");
            setTimeout(() => {
              button.textContent = t("code.copy");
            }, 1500);
          },
          () => {
            button.textContent = t("code.copyFailed");
          },
        );
      });
      pre.appendChild(button);
      buttons.push(button);
    }
    return () => {
      for (const button of buttons) {
        button.remove();
      }
    };
  }, [html]);

  return (
    <div
      ref={ref}
      class={className === undefined ? "wqf-rich" : `wqf-rich ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
