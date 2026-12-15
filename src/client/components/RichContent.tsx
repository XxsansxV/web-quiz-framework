import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { useContentLang } from "../content-lang";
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
 * Renders compiled quiz HTML (a prompt, option, or explanation from a
 * `CompiledQuiz`) and adds a copy button to code blocks. Carries the quiz's
 * `lang` and direction when the quiz sets one.
 *
 * The HTML is inserted as-is. Only pass HTML the build produced: it is
 * sanitized at build time, and `RichContent` does not sanitize it again.
 * Never pass user input or HTML from another source.
 */
export function RichContent({ html, class: className }: RichContentProps): JSX.Element {
  const t = useTranslate();
  const contentLang = useContentLang();
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (root === null) {
      return;
    }
    const toolbars: HTMLElement[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const pre of root.querySelectorAll("pre")) {
      // The button sits in a bar above the code so it never covers a line.
      const toolbar = document.createElement("div");
      toolbar.className = "wqf-code-toolbar";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "wqf-copy-button";
      // The accessible name follows the visible state ("Copied", "Copying is
      // off"), and the toolbar announces it.
      toolbar.setAttribute("aria-live", "polite");
      const show = (
        key: "code.copy" | "code.copied" | "code.copyFailed" | "code.copyBlocked",
      ): void => {
        button.textContent = t(key);
        button.setAttribute("aria-label", key === "code.copy" ? t("code.copyCode") : t(key));
      };
      const resetLater = (): void => {
        timers.push(setTimeout(() => show("code.copy"), 1500));
      };
      show("code.copy");
      button.addEventListener("click", () => {
        // Clipboard.writeText does not emit a copy event. Let the quiz's
        // integrity monitor record the attempt and enforce its copy policy.
        if (!button.dispatchEvent(new Event("copy", { bubbles: true, cancelable: true }))) {
          show("code.copyBlocked");
          resetLater();
          return;
        }
        const clipboard = (navigator as Navigator & { clipboard?: Clipboard }).clipboard;
        const code = pre.querySelector("code")?.textContent ?? pre.textContent ?? "";
        if (clipboard === undefined) {
          return;
        }
        void clipboard.writeText(code).then(
          () => {
            show("code.copied");
            resetLater();
          },
          () => {
            show("code.copyFailed");
            resetLater();
          },
        );
      });
      toolbar.appendChild(button);
      pre.before(toolbar);
      pre.classList.add("wqf-has-toolbar");
      toolbars.push(toolbar);
    }
    return () => {
      for (const timer of timers) {
        clearTimeout(timer);
      }
      for (const toolbar of toolbars) {
        toolbar.nextElementSibling?.classList.remove("wqf-has-toolbar");
        toolbar.remove();
      }
    };
  }, [html]);

  return (
    <div
      ref={ref}
      class={className === undefined ? "wqf-rich" : `wqf-rich ${className}`}
      {...contentLang}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
