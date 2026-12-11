import type { JSX } from "preact";
import { useMemo } from "preact/hooks";
import { shuffleOptions } from "../../../engine";
import type { CompiledSingleChoiceQuestion } from "../../../schema";
import { ChoiceOption } from "./ChoiceOption";
import { choiceStatus, QuestionFrame } from "./Frame";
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
  const graded = showCorrectAnswer && result !== undefined;
  return (
    <QuestionFrame question={question} disabled={disabled}>
      <div class="wqf-options">
        {options.map((option) => (
          <ChoiceOption
            key={option.id}
            inputId={`${name}-${option.id}`}
            type="radio"
            name={name}
            value={option.id}
            checked={selected === option.id}
            onChange={() => {
              onChange({ type: "single-choice", selectedOptionId: option.id });
            }}
            status={choiceStatus(
              graded,
              selected === option.id,
              option.id === question.correctOptionId,
            )}
            html={option.text}
          />
        ))}
      </div>
    </QuestionFrame>
  );
}
