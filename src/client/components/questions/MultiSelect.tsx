import type { JSX } from "preact";
import { useMemo } from "preact/hooks";
import { shuffleOptions } from "../../../engine";
import type { CompiledMultiSelectQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

export function MultiSelect({
  question,
  answer,
  onChange,
  result,
  disabled,
  showCorrectAnswer,
  optionSeed,
}: QuestionComponentProps<CompiledMultiSelectQuestion>): JSX.Element {
  const options = useMemo(
    () =>
      optionSeed === undefined ? question.options : shuffleOptions(question.options, optionSeed),
    [question.options, optionSeed],
  );
  const t = useTranslate();
  const selected = answer?.type === "multi-select" ? answer.selectedOptionIds : [];
  const name = `wqf-${question.id}`;
  const toggle = (optionId: string): void => {
    const next = selected.includes(optionId)
      ? selected.filter((id) => id !== optionId)
      : [...selected, optionId];
    onChange({ type: "multi-select", selectedOptionIds: next });
  };

  return (
    <fieldset class="wqf-question wqf-question--multi-select" disabled={disabled}>
      <legend class="wqf-question__prompt">
        <RichContent html={question.prompt} />
      </legend>
      <p class="wqf-question__instruction" id={`${name}-instruction`}>
        {t("question.selectAll")}
      </p>
      <div class="wqf-options" aria-describedby={`${name}-instruction`}>
        {options.map((option) => {
          const inputId = `${name}-${option.id}`;
          const isCorrect =
            showCorrectAnswer &&
            result !== undefined &&
            question.correctOptionIds.includes(option.id);
          const isWrong =
            showCorrectAnswer &&
            result !== undefined &&
            selected.includes(option.id) &&
            !question.correctOptionIds.includes(option.id);
          return (
            <label
              key={option.id}
              for={inputId}
              class={`wqf-option${isCorrect ? " wqf-option--correct" : ""}${isWrong ? " wqf-option--incorrect" : ""}`}
            >
              <input
                id={inputId}
                type="checkbox"
                name={name}
                value={option.id}
                data-wqf-nav="options"
                checked={selected.includes(option.id)}
                onChange={() => {
                  toggle(option.id);
                }}
              />
              <RichContent html={option.text} class="wqf-option__text" />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
