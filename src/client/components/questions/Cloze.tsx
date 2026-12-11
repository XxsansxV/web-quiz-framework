import { render, type JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { CompiledClozeQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

/** Matches the blank placeholders the content compiler emits, in document order. */
const BLANK_PLACEHOLDER = /data-wqf-blank="([^"]*)"/g;

/**
 * Fill-in-the-blank: the prompt is compiled as one Markdown document with
 * `<span data-wqf-blank="id">` placeholders, so formatting may span a blank.
 * In the browser each placeholder receives its input; without a DOM (SSR) the
 * inputs are listed after the prompt instead.
 */
export function Cloze({
  question,
  answer,
  onChange,
  disabled,
}: QuestionComponentProps<CompiledClozeQuestion>): JSX.Element {
  const t = useTranslate();
  const containerRef = useRef<HTMLDivElement>(null);
  /** Placeholders that currently hold a rendered input. */
  const mountedRef = useRef<HTMLElement[]>([]);
  const responses = answer?.type === "cloze" ? answer.responses : {};
  const blanksById = new Map(question.blanks.map((blank) => [blank.id, blank]));
  const occurrences = [...question.prompt.matchAll(BLANK_PLACEHOLDER)]
    .map((match) => match[1] ?? "")
    .filter((blankId) => blanksById.has(blankId));

  const input = (blankId: string, number: number): JSX.Element => (
    <input
      class="wqf-cloze__input"
      type="text"
      value={responses[blankId] ?? ""}
      placeholder={blanksById.get(blankId)?.placeholder ?? ""}
      aria-label={t("question.blank", { number, name: blankId })}
      data-wqf-nav="options"
      autoComplete="off"
      disabled={disabled}
      onInput={(event) => {
        onChange({
          type: "cloze",
          responses: { ...responses, [blankId]: event.currentTarget.value },
        });
      }}
    />
  );

  const placeholders = (): HTMLElement[] =>
    containerRef.current === null
      ? []
      : [...containerRef.current.querySelectorAll<HTMLElement>("[data-wqf-blank]")].filter(
          (element) => blanksById.has(element.dataset["wqfBlank"] ?? ""),
        );

  // Runs after every render so the inputs always reflect current props.
  useLayoutEffect(() => {
    const current = placeholders();
    for (const element of mountedRef.current) {
      if (!current.includes(element)) {
        render(null, element);
      }
    }
    mountedRef.current = current;
    current.forEach((element, index) => {
      if (element.dataset["wqfMounted"] !== "true") {
        element.textContent = "";
        element.dataset["wqfMounted"] = "true";
      }
      render(input(element.dataset["wqfBlank"] ?? "", index + 1), element);
    });
  });

  useLayoutEffect(
    () => () => {
      for (const element of mountedRef.current) {
        render(null, element);
      }
    },
    [],
  );

  return (
    <fieldset class="wqf-question wqf-question--cloze" disabled={disabled}>
      <legend class="wqf-question__prompt">{t("question.fillBlanks")}</legend>
      <div class="wqf-cloze" ref={containerRef}>
        <RichContent html={question.prompt} class="wqf-cloze__text" />
        {typeof document === "undefined" && (
          <div class="wqf-cloze__fallback">
            {occurrences.map((blankId, index) => (
              <span key={`blank-${index}`}>{input(blankId, index + 1)}</span>
            ))}
          </div>
        )}
      </div>
    </fieldset>
  );
}
