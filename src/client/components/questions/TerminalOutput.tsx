import type { JSX } from "preact";
import type { CompiledTerminalOutputQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { ChoiceOption } from "./ChoiceOption";
import { choiceStatus, QuestionFrame } from "./Frame";
import type { QuestionComponentProps } from "./types";

/** Terminal transcript plus single-choice output options. */
export function TerminalOutput({
  question,
  answer,
  onChange,
  result,
  disabled,
  showCorrectAnswer,
}: QuestionComponentProps<CompiledTerminalOutputQuestion>): JSX.Element {
  const t = useTranslate();
  const selected = answer?.type === "terminal-output" ? answer.selectedOptionId : null;
  const name = `wqf-${question.id}`;
  const graded = showCorrectAnswer && result !== undefined;
  return (
    <QuestionFrame question={question} disabled={disabled}>
      <pre class="wqf-terminal" aria-label={t("question.commandLabel", { shell: question.shell })}>
        <code>
          <span class="wqf-terminal__prompt" aria-hidden="true">
            $&nbsp;
          </span>
          {question.command}
        </code>
      </pre>
      <div class="wqf-options">
        {question.options.map((option) => (
          <ChoiceOption
            key={option.id}
            inputId={`${name}-${option.id}`}
            type="radio"
            name={name}
            value={option.id}
            checked={selected === option.id}
            onChange={() => {
              onChange({ type: "terminal-output", selectedOptionId: option.id });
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
