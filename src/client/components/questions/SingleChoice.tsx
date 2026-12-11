import type { JSX } from "preact";
import { useMemo } from "preact/hooks";
import { shuffleOptions } from "../../../engine";
import type { CompiledSingleChoiceQuestion } from "../../../schema";
import { RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

export function SingleChoice({
  question,
  answer,
  onChange,
  result,
  disabled,
  showCorrectAnswer,
  optionSeed,
}: QuestionComponentProps<CompiledSingleChoiceQuestion>): JSX.Element {
  const options = useMemo(
    () =>
      optionSeed === undefined ? question.options : shuffleOptions(question.options, optionSeed),
    [question.options, optionSeed],
  );
  const selected = answer?.type === "single-choice" ? answer.selectedOptionId : null;
  const name = `wqf-${question.id}`;
  return (
    <fieldset class="wqf-question wqf-question--single-choice" disabled={disabled}>
      <legend class="wqf-question__prompt">
        <RichContent html={question.prompt} />
      </legend>
      <div class="wqf-options">
        {options.map((option) => {
          const inputId = `${name}-${option.id}`;
          const isCorrect =
            showCorrectAnswer && result !== undefined && option.id === question.correctOptionId;
          const isWrong =
            showCorrectAnswer &&
            result !== undefined &&
            selected === option.id &&
            option.id !== question.correctOptionId;
          return (
            <label
              key={option.id}
              for={inputId}
              class={`wqf-option${isCorrect ? " wqf-option--correct" : ""}${isWrong ? " wqf-option--incorrect" : ""}`}
            >
              <input
                id={inputId}
                type="radio"
                name={name}
                value={option.id}
                data-wqf-nav="options"
                checked={selected === option.id}
                onChange={() => {
                  onChange({ type: "single-choice", selectedOptionId: option.id });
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
