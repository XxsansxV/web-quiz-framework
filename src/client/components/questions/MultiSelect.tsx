import type { JSX } from "preact";
import type { CompiledMultiSelectQuestion } from "../../../schema";
import { RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

export function MultiSelect({
  question,
  answer,
  onChange,
  result,
  disabled,
  showCorrectAnswer,
}: QuestionComponentProps<CompiledMultiSelectQuestion>): JSX.Element {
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
        Select all that apply.
      </p>
      <div class="wqf-options" aria-describedby={`${name}-instruction`}>
        {question.options.map((option) => {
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
            <div
              key={option.id}
              class={`wqf-option${isCorrect ? " wqf-option--correct" : ""}${isWrong ? " wqf-option--incorrect" : ""}`}
            >
              <input
                id={inputId}
                type="checkbox"
                name={name}
                value={option.id}
                checked={selected.includes(option.id)}
                onChange={() => {
                  toggle(option.id);
                }}
              />
              <label for={inputId} class="wqf-option__label">
                <RichContent html={option.text} class="wqf-option__text" />
              </label>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
