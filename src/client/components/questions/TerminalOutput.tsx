import type { JSX } from "preact";
import type { CompiledTerminalOutputQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { RichContent } from "../RichContent";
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
  return (
    <fieldset class="wqf-question wqf-question--terminal-output" disabled={disabled}>
      <legend class="wqf-question__prompt">
        <RichContent html={question.prompt} />
      </legend>
      <pre class="wqf-terminal" aria-label={t("question.commandLabel", { shell: question.shell })}>
        <code>
          <span class="wqf-terminal__prompt" aria-hidden="true">
            $&nbsp;
          </span>
          {question.command}
        </code>
      </pre>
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
                  onChange({ type: "terminal-output", selectedOptionId: option.id });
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
