import type { JSX } from "preact";
import type { CompiledTrueFalseQuestion } from "../../../schema";
import { RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

export function TrueFalse({
  question,
  answer,
  onChange,
  result,
  disabled,
  showCorrectAnswer,
}: QuestionComponentProps<CompiledTrueFalseQuestion>): JSX.Element {
  const selected = answer?.type === "true-false" ? answer.selectedBoolean : null;
  const name = `wqf-${question.id}`;
  const options = [
    { value: true, label: question.labels.true },
    { value: false, label: question.labels.false },
  ];

  return (
    <fieldset class="wqf-question wqf-question--true-false" disabled={disabled}>
      <legend class="wqf-question__prompt">
        <RichContent html={question.prompt} />
      </legend>
      <div class="wqf-options wqf-options--pills">
        {options.map((option) => {
          const inputId = `${name}-${option.value ? "true" : "false"}`;
          const isCorrect =
            showCorrectAnswer && result !== undefined && option.value === question.correctAnswer;
          const isWrong =
            showCorrectAnswer &&
            result !== undefined &&
            selected === option.value &&
            option.value !== question.correctAnswer;
          return (
            <label
              key={inputId}
              for={inputId}
              class={`wqf-option wqf-option--pill${isCorrect ? " wqf-option--correct" : ""}${isWrong ? " wqf-option--incorrect" : ""}`}
            >
              <input
                id={inputId}
                type="radio"
                name={name}
                value={option.value ? "true" : "false"}
                data-wqf-nav="options"
                checked={selected === option.value}
                onChange={() => {
                  onChange({ type: "true-false", selectedBoolean: option.value });
                }}
              />
              <span class="wqf-option__label">{option.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
