import type { JSX } from "preact";
import { useMemo } from "preact/hooks";
import { shuffleOptions } from "../../../engine";
import type { CompiledMultiSelectQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { ChoiceOption } from "./ChoiceOption";
import { choiceStatus, QuestionFrame } from "./Frame";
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
  const graded = showCorrectAnswer && result !== undefined;
  const toggle = (optionId: string): void => {
    const next = selected.includes(optionId)
      ? selected.filter((id) => id !== optionId)
      : [...selected, optionId];
    onChange({ type: "multi-select", selectedOptionIds: next });
  };

  return (
    <QuestionFrame question={question} disabled={disabled}>
      <p class="wqf-question__instruction" id={`${name}-instruction`}>
        {t("question.selectAll")}
      </p>
      <div class="wqf-options" aria-describedby={`${name}-instruction`}>
        {options.map((option) => (
          <ChoiceOption
            key={option.id}
            inputId={`${name}-${option.id}`}
            type="checkbox"
            name={name}
            value={option.id}
            checked={selected.includes(option.id)}
            onChange={() => {
              toggle(option.id);
            }}
            status={choiceStatus(
              graded,
              selected.includes(option.id),
              question.correctOptionIds.includes(option.id),
            )}
            missedLabel="missed"
            html={option.text}
          />
        ))}
      </div>
    </QuestionFrame>
  );
}
