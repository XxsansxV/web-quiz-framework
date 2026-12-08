import type { JSX } from "preact";
import type { CompiledShortAnswerQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { RichContent } from "../RichContent";
import type { QuestionComponentProps } from "./types";

export function ShortAnswer({
  question,
  answer,
  onChange,
  result,
  disabled,
  showCorrectAnswer,
  onCheck,
}: QuestionComponentProps<CompiledShortAnswerQuestion>): JSX.Element {
  const t = useTranslate();
  const text = answer?.type === "short-answer" ? answer.text : "";
  const inputId = `wqf-${question.id}-input`;

  return (
    <fieldset class="wqf-question wqf-question--short-answer" disabled={disabled}>
      <legend class="wqf-question__prompt">
        <RichContent html={question.prompt} />
      </legend>
      <label for={inputId} class="wqf-visually-hidden">
        {t("question.yourAnswer")}
      </label>
      <input
        id={inputId}
        class="wqf-text-input"
        type="text"
        value={text}
        placeholder={question.placeholder ?? t("question.typeAnswer")}
        autoComplete="off"
        onInput={(event) => {
          onChange({ type: "short-answer", text: event.currentTarget.value });
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && onCheck !== undefined) {
            event.preventDefault();
            onCheck();
          }
        }}
      />
      {question.caseSensitive && (
        <p class="wqf-question__instruction">{t("question.caseSensitive")}</p>
      )}
      {showCorrectAnswer && result !== undefined && (
        <div class="wqf-answer-key">
          <p class="wqf-answer-key__title">{t("question.acceptedAnswers")}</p>
          <ul>
            {question.acceptedAnswers.map((accepted) => (
              <li key={accepted}>
                <code>{accepted}</code>
              </li>
            ))}
            {question.regexPattern !== undefined && (
              <li>
                {t("question.regexPrefix")} <code>{question.regexPattern}</code>
                {question.caseSensitive ? "" : ` ${t("question.regexCaseInsensitive")}`}
              </li>
            )}
          </ul>
        </div>
      )}
    </fieldset>
  );
}
