import type { JSX } from "preact";
import type { CompiledTrueFalseQuestion } from "../../../schema";
import { ChoiceOption } from "./ChoiceOption";
import { choiceStatus, QuestionFrame } from "./Frame";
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
  const graded = showCorrectAnswer && result !== undefined;
  const options = [
    { value: true, label: question.labels.true },
    { value: false, label: question.labels.false },
  ];

  return (
    <QuestionFrame question={question} disabled={disabled}>
      <div class="wqf-options wqf-options--pills">
        {options.map((option) => {
          const value = option.value ? "true" : "false";
          return (
            <ChoiceOption
              key={value}
              inputId={`${name}-${value}`}
              type="radio"
              name={name}
              value={value}
              checked={selected === option.value}
              onChange={() => {
                onChange({ type: "true-false", selectedBoolean: option.value });
              }}
              status={choiceStatus(
                graded,
                selected === option.value,
                option.value === question.correctAnswer,
              )}
              text={option.label}
              pill
            />
          );
        })}
      </div>
    </QuestionFrame>
  );
}
