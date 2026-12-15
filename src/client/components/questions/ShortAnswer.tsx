import type { JSX } from "preact";
import type { CompiledShortAnswerQuestion } from "../../../schema";
import { useTranslate } from "../../i18n";
import { QuestionFrame } from "./Frame";
import type { QuestionComponentProps } from "./types";
import { useContentLang } from "../../content-lang";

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
  const contentLang = useContentLang();
  const text = answer?.type === "short-answer" ? answer.text : "";
  const inputId = `wqf-${question.id}-input`;

  return (
    <QuestionFrame question={question} disabled={disabled}>
      <label for={inputId} class="wqf-visually-hidden">
        {t("question.yourAnswer")}
      </label>
      <input
        id={inputId}
        class="wqf-text-input"
        type="text"
        {...contentLang}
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
    </QuestionFrame>
  );
}
