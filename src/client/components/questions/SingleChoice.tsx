import type { JSX } from "preact";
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
}: QuestionComponentProps<CompiledSingleChoiceQuestion>): JSX.Element {
  const selected = answer?.type === "single-choice" ? answer.selectedOptionId : null;
  const name = `wqf-${question.id}`;
  return (
    <fieldset class="wqf-question wqf-question--single-choice" disabled={disabled}>
      <legend class="wqf-question__prompt">
        <RichContent html={question.prompt} />
      </legend>
      <div class="wqf-options">
        {question.options.map((option) => {
          const inputId = `${name}-${option.id}`;
          const isCorrect =
            showCorrectAnswer && result !== undefined && option.id === question.correctOptionId;
          const isWrong =
            showCorrectAnswer &&
            result !== undefined &&
            selected === option.id &&
            option.id !== question.correctOptionId;
          return (
            <div
              key={option.id}
              class={`wqf-option${isCorrect ? " wqf-option--correct" : ""}${isWrong ? " wqf-option--incorrect" : ""}`}
            >
              <input
                id={inputId}
                type="radio"
                name={name}
                value={option.id}
                checked={selected === option.id}
                onChange={() => {
                  onChange({ type: "single-choice", selectedOptionId: option.id });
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
